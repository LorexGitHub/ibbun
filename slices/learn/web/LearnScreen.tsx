import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { buttonClass, Loading, State as Shown, TableScreen, useHome, useLevelFilter } from "@ibbun/ui";
import { JLPT_LEVELS, type JlptLevel } from "@ibbun/shared";
import type { Batch, Level, State, StoryStart } from "../contract.ts";
import type { Tally } from "./batch-view.ts";
import { learnApi, type LearnApi } from "./learn-client.ts";
import { Session } from "./Session.tsx";
import { StartPage } from "./StartPage.tsx";
import { Ending } from "./TallyScreen.tsx";
import "./learn.css";
import { message, t } from "./words.ts";

const PLACE = "/learn";
const SESSION = "/learn/batch";

const nowFromUrl = () => new URLSearchParams(globalThis.location.search).get("now");

const LearnNow = ({ id, api, onFinished }: { id: string; api: LearnApi; onFinished: (tally: Tally, story: StoryStart) => void }) => {
  const [batch, setBatch] = useState<Batch | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(() => {
    setFailed(null);
    void api.now(id).then(setBatch, (e: Error) => setFailed(e.message));
  }, [api, id]);
  useEffect(load, [load]);
  if (failed) return <Failed failed={failed} onRetry={load} />;
  if (!batch) return <Waiting />;
  if (batch.items.length === 0) return <NothingToTeach />;
  return <Session batch={batch} api={api} now onFinished={onFinished} />;
};

const Waiting = () => (
  <TableScreen>
    <Loading />
  </TableScreen>
);

const Failed = ({ failed, onRetry }: { failed: string; onRetry: () => void }) => (
  <TableScreen>
    <Shown heading={1} title={t("Learn did not load")} note={message(failed)} onRetry={onRetry} />
  </TableScreen>
);

const NothingToTeach = () => (
  <TableScreen
    panel={
      <div className="learn-actions">
        <a className={buttonClass({ variant: "primary" })} href="/learn">
          {t("Learn something else")}
        </a>
      </div>
    }
  >
    <Shown heading={1} title={t("This item cannot be taught yet")} fact={t("Only Grammar Points are taught here, and it needs an approved Example.")} />
  </TableScreen>
);

type Loaded = { state: State; batch: Batch };

const jlptOf = (level: Level | undefined) => JLPT_LEVELS.find((jlpt) => jlpt === level);

const useDeal = (api: LearnApi) => {
  const inAddress = useLevelFilter();
  const [picked, setPicked] = useState<Level | null>(null);
  const [dealing, setDealing] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const turn = useRef(0);
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const level = picked ? jlptOf(picked) : inAddress;

  const deal = useCallback((coming: Promise<[State, Batch]>) => {
    const mine = ++turn.current;
    const latest = (act: () => void) => () => {
      if (mine !== turn.current) return;
      setDealing(false);
      act();
    };
    return coming.then(
      ([state, batch]) => latest(() => setLoaded({ state, batch }))(),
      (e: Error) => latest(() => {
        setPicked(null);
        setFailed(e.message);
      })(),
    );
  }, []);
  const load = useCallback(() => void deal(Promise.all([api.state(), api.batch(level)])), [api, deal, level]);
  const pick = (next: Level) => {
    setPicked(next);
    setDealing(true);
    const saved = saves.current.then(() => api.saveLevels([next]));
    saves.current = saved.catch(() => undefined);
    const jlpt = jlptOf(next);
    void deal(Promise.all([saved, jlpt ? api.batch(jlpt) : saved.then(() => api.batch())]));
  };
  useEffect(() => {
    setPicked(null);
    void deal(Promise.all([api.state(), api.batch(inAddress)]));
  }, [api, deal, inAddress]);

  return {
    level,
    chosen: picked ?? inAddress,
    dealing,
    loaded,
    failed,
    pick,
    again: () => {
      setLoaded(null);
      load();
    },
    retry: () => {
      setFailed(null);
      load();
    },
  };
};

const useStart = (api: LearnApi, level: JlptLevel | undefined) => {
  const [started, setStarted] = useState(false);
  const start = ({ items }: Batch) => {
    setStarted(items.length > 0);
    // why: the end of the quiz asks for the story again, so a failure here costs nothing
    if (items.length > 0) void api.start(level).catch(() => undefined);
  };
  return { started, start };
};

const useNothingWaiting = (loaded: Loaded | null) => {
  const { waiting } = useHome();
  const doneForToday = loaded?.state.doneForToday;
  useEffect(() => {
    if (doneForToday) waiting({ "/learn": 0 });
  }, [doneForToday, waiting]);
};

export const LearnScreen = ({ api = learnApi, nowId = nowFromUrl() }: { api?: LearnApi; nowId?: string | null }) => {
  const [now, setNow] = useState(nowId);
  const { level, chosen, dealing, loaded, failed, pick, again, retry } = useDeal(api);
  const [ended, setEnded] = useState<{ tally: Tally; story: StoryStart } | null>(null);
  const { started, start } = useStart(api, level);
  const { begin } = useHome();
  useNothingWaiting(loaded);
  const studying = now !== null || ended !== null || started;
  useLayoutEffect(() => begin(studying ? SESSION : PLACE), [begin, studying]);

  const finished = (tally: Tally, story: StoryStart) => {
    setEnded({ tally, story });
    setNow(null);
    again();
  };
  const keepGoing = (batch: Batch) => {
    setEnded(null);
    start(batch);
  };

  if (now) return <LearnNow id={now} api={api} onFinished={finished} />;
  if (failed) return <Failed failed={failed} onRetry={retry} />;
  if (ended) return <Ending tally={ended.tally} story={ended.story} loaded={loaded} api={api} onMore={keepGoing} />;
  if (!loaded) return <Waiting />;
  if (started) return <Session batch={loaded.batch} api={api} now={false} onFinished={finished} />;
  return <StartPage state={loaded.state} batch={loaded.batch} chosen={chosen} dealing={dealing} onLevel={pick} onStart={() => start(loaded.batch)} />;
};
