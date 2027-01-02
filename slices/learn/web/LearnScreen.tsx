import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { buttonClass, Loading, State as Shown, TableScreen, useHome, useLevelFilter } from "@ibbun/ui";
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

const useStart = (api: LearnApi, level: ReturnType<typeof useLevelFilter>) => {
  const [started, setStarted] = useState(false);
  const start = ({ items }: Batch) => {
    setStarted(items.length > 0);
    // why: the end of the quiz asks for the story again, so a failure here costs nothing
    if (items.length > 0) void api.start(level).catch(() => undefined);
  };
  return { started, start };
};

export const LearnScreen = ({ api = learnApi, nowId = nowFromUrl() }: { api?: LearnApi; nowId?: string | null }) => {
  const [now, setNow] = useState(nowId);
  const [loaded, setLoaded] = useState<{ state: State; batch: Batch } | null>(null);
  const [ended, setEnded] = useState<{ tally: Tally; story: StoryStart } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const level = useLevelFilter();
  const { started, start } = useStart(api, level);
  const { begin } = useHome();
  const studying = now !== null || ended !== null || started;
  useLayoutEffect(() => begin(studying ? SESSION : PLACE), [begin, studying]);
  const load = useCallback(
    () => Promise.all([api.state(), api.batch(level)]).then(([state, batch]) => setLoaded({ state, batch }), (e: Error) => setFailed(e.message)),
    [api, level],
  );
  useEffect(() => void load(), [load]);

  const saveLevels = (levels: Level[]) => api.saveLevels(levels).then(load, (e: Error) => setFailed(e.message));
  const finished = (tally: Tally, story: StoryStart) => {
    setEnded({ tally, story });
    setNow(null);
    setLoaded(null);
    void load();
  };
  const keepGoing = (batch: Batch) => {
    setEnded(null);
    start(batch);
  };

  if (now) return <LearnNow id={now} api={api} onFinished={finished} />;
  if (failed) return <Failed failed={failed} onRetry={() => (setFailed(null), void load())} />;
  if (ended) return <Ending tally={ended.tally} story={ended.story} loaded={loaded} api={api} onMore={keepGoing} />;
  if (!loaded) return <Waiting />;
  if (started) return <Session batch={loaded.batch} api={api} now={false} onFinished={finished} />;
  return <StartPage state={loaded.state} batch={loaded.batch} filter={level} onLevels={(l) => void saveLevels(l)} onStart={() => start(loaded.batch)} />;
};
