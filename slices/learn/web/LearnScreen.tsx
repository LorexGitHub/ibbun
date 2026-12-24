import { useCallback, useEffect, useState } from "react";
import { buttonClass, Loading, State as Shown, TableScreen, useLevelFilter } from "@ibbun/ui";
import type { Batch, Level, State } from "../contract.ts";
import type { Face, Tally } from "./batch-view.ts";
import { learnApi, type LearnApi } from "./learn-client.ts";
import { Session } from "./Session.tsx";
import { StartPage } from "./StartPage.tsx";
import { Ending } from "./TallyScreen.tsx";
import "./learn.css";

const nowFromUrl = () => new URLSearchParams(globalThis.location.search).get("now");

const LearnNow = ({ id, api, onBegin, onFinished }: { id: string; api: LearnApi; onBegin: (batch: Batch) => void; onFinished: (tally: Tally) => void }) => {
  const [batch, setBatch] = useState<Batch | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(() => {
    setFailed(null);
    void api.now(id).then(
      (loaded) => {
        setBatch(loaded);
        onBegin(loaded);
      },
      (e: Error) => setFailed(e.message),
    );
  }, [api, id, onBegin]);
  useEffect(load, [load]);
  if (failed) return <Failed message={failed} onRetry={load} />;
  if (!batch) return <Waiting />;
  if (batch.items.length === 0) return <NothingToTeach />;
  return <Session batch={batch} api={api} now onFinished={onFinished} />;
};

const Waiting = () => (
  <TableScreen>
    <Loading />
  </TableScreen>
);

const Failed = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <TableScreen>
    <Shown heading={1} title="Learn did not load" note={message} onRetry={onRetry} />
  </TableScreen>
);

const NothingToTeach = () => (
  <TableScreen
    panel={
      <div className="learn-actions">
        <a className={buttonClass({ variant: "primary" })} href="/learn">
          Learn something else
        </a>
      </div>
    }
  >
    <Shown heading={1} title="This item cannot be taught yet" fact="Only Grammar Points are taught here, and it needs an approved Example." />
  </TableScreen>
);

const storyFor = ({ learned, items }: Tally, enqueued: boolean | undefined): Face[] | null => (learned > 0 && enqueued ? items : null);

export const LearnScreen = ({ api = learnApi, nowId = nowFromUrl() }: { api?: LearnApi; nowId?: string | null }) => {
  const [now, setNow] = useState(nowId);
  const [loaded, setLoaded] = useState<{ state: State; batch: Batch } | null>(null);
  const [ended, setEnded] = useState<{ tally: Tally; story: Face[] | null } | null>(null);
  const [started, setStarted] = useState(false);
  const [enqueued, setEnqueued] = useState<boolean>();
  const [failed, setFailed] = useState<string | null>(null);
  const level = useLevelFilter();
  const load = useCallback(
    () => Promise.all([api.state(), api.batch(level)]).then(([state, batch]) => setLoaded({ state, batch }), (e: Error) => setFailed(e.message)),
    [api, level],
  );
  useEffect(() => void load(), [load]);

  const saveLevels = (levels: Level[]) => api.saveLevels(levels).then(load, (e: Error) => setFailed(e.message));
  const finished = (tally: Tally) => {
    setEnded({ tally, story: storyFor(tally, enqueued) });
    setStarted(false);
    setNow(null);
    setLoaded(null);
    void load();
  };
  const askText = useCallback(
    (batch: Batch) => {
      const ids = batch.items.map((i) => i.lesson.studyItemId);
      setEnqueued(false);
      // why: a failed request only means there is no text to offer
      void api.startText(ids).then(setEnqueued, () => undefined);
    },
    [api],
  );
  const start = (batch: Batch) => {
    setStarted(true);
    askText(batch);
  };
  const keepGoing = (batch: Batch) => {
    setEnded(null);
    if (batch.items[0]) start(batch);
  };

  if (now) return <LearnNow id={now} api={api} onBegin={askText} onFinished={finished} />;
  if (failed) return <Failed message={failed} onRetry={() => (setFailed(null), void load())} />;
  if (ended) return <Ending tally={ended.tally} story={ended.story} next={loaded ? loaded.batch : null} api={api} onMore={keepGoing} />;
  if (!loaded) return <Waiting />;
  if (started) return <Session batch={loaded.batch} api={api} now={false} onFinished={finished} />;
  return <StartPage state={loaded.state} batch={loaded.batch} filter={level} onLevels={(l) => void saveLevels(l)} onStart={() => start(loaded.batch)} />;
};
