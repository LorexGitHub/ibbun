import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Loading, State, useLevelFilter } from "@ibbun/ui";
import type { EpisodeLists, TextView } from "../contract.ts";
import { loadBatchText, loadEpisodes, loadPassage, lookUp, markRead } from "./api.ts";
import { EpisodeList } from "./EpisodeList.tsx";
import { TextReader } from "./TextReader.tsx";

type Loaded<T> = { state: "loading" } | { state: "failed"; retry: () => void } | { state: "ready"; value: T };

/** Loads once per key, and again on a failed load's retry. */
export const useLoaded = <T,>(load: () => Promise<T>, key: string): Loaded<T> => {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ id: string; result: Loaded<T> } | null>(null);
  const id = `${key}#${attempt}`;
  useEffect(() => {
    let live = true;
    const retry = () => setAttempt((n) => n + 1);
    load().then(
      (value) => live && setLoaded({ id, result: { state: "ready", value } }),
      () => live && setLoaded({ id, result: { state: "failed", retry } }),
    );
    return () => {
      live = false;
    };
  }, [id]);
  return loaded?.id === id ? loaded.result : { state: "loading" };
};

/** What was loaded, or that it is loading, or a failed load with Try again. Inline inside a screen that has more to show. */
export const Shown = <T,>({ loaded, inline = false, children }: { loaded: Loaded<T>; inline?: boolean; children: (value: T) => React.ReactNode }) => {
  if (loaded.state === "ready") return <>{children(loaded.value)}</>;
  if (loaded.state === "loading") return <Loading status />;
  return <State mark="読" heading={inline ? 3 : 2} inline={inline} title="This did not load" fact="Check your connection, then try again." onRetry={loaded.retry} />;
};

/** The Learner's episodes, of one level when the Level filter names one. */
export const EpisodesScreen = () => {
  const level = useLevelFilter();
  return <Shown<EpisodeLists> loaded={useLoaded(() => loadEpisodes(level), `episodes:${level}`)}>{(lists) => <EpisodeList lists={lists} />}</Shown>;
};

/** A text as a session: its Lookups are logged, and Done for now calls `onDone`. */
export const TextShown = ({ loaded, onDone }: { loaded: Loaded<TextView>; onDone: () => void }) => (
  <Shown loaded={loaded}>{(text) => <TextReader text={text} onLookup={lookUp} onDone={onDone} />}</Shown>
);

/** Done for now marks the Batch Text read, then opens the next Unread one, or goes back to Today. */
export const BatchTextScreen = () => {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const done = () =>
    void markRead(id).then(
      ({ next }) => navigate(next ? `/reading/texts/${next}` : "/"),
      () => setFailed(true),
    );
  return (
    <>
      {failed && <p role="alert">That you read this could not be saved. Press Done for now to try again.</p>}
      <TextShown loaded={useLoaded(() => loadBatchText(id), `batch:${id}`)} onDone={done} />
    </>
  );
};

export const PassageScreen = () => {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  return <TextShown loaded={useLoaded(() => loadPassage(id), `passage:${id}`)} onDone={() => navigate("/reading")} />;
};
