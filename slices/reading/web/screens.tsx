import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { Loading, State, TableScreen, useLevelFilter } from "@ibbun/ui";
import type { EpisodeLists, MarkRequest, TextView } from "../contract.ts";
import { loadBatchText, loadEpisodes, loadPassage, lookUp, markRead, saveMark } from "./api.ts";
import { EpisodeList } from "./EpisodeList.tsx";
import type { Finish } from "./Ending.tsx";
import { TextReader } from "./TextReader.tsx";

type Loaded<T> = { state: "loading" } | { state: "failed"; retry: () => void } | { state: "ready"; value: T };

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

export const Shown = <T,>({ loaded, inline = false, children }: { loaded: Loaded<T>; inline?: boolean; children: (value: T) => React.ReactNode }) => {
  if (loaded.state === "ready") return <>{children(loaded.value)}</>;
  const note = loaded.state === "loading" ? (
    <Loading status />
  ) : (
    <State mark="読" heading={inline ? 3 : 2} inline={inline} title="This did not load" fact="Check your connection, then try again." onRetry={loaded.retry} />
  );
  return inline ? note : <TableScreen>{note}</TableScreen>;
};

export const EpisodesScreen = () => {
  const level = useLevelFilter();
  return <Shown<EpisodeLists> loaded={useLoaded(() => loadEpisodes(level), `episodes:${level}`)}>{(lists) => <EpisodeList lists={lists} counted={level === undefined} />}</Shown>;
};

export const TextShown = ({ loaded, finish, onMark = null }: { loaded: Loaded<TextView>; finish: Finish; onMark?: ((mark: MarkRequest) => Promise<void>) | null }) => (
  <Shown loaded={loaded}>{(text) => <TextReader text={text} onLookup={lookUp} onMark={onMark} finish={finish} />}</Shown>
);

export const BatchTextScreen = () => {
  const { id = "" } = useParams();
  const finish: Finish = { read: () => markRead(id).then(({ next }) => next), back: { to: "/", label: "Back to Today" } };
  return <TextShown loaded={useLoaded(() => loadBatchText(id), `batch:${id}`)} finish={finish} onMark={(mark) => saveMark(id, mark)} />;
};

export const PassageScreen = () => {
  const { id = "" } = useParams();
  return <TextShown loaded={useLoaded(() => loadPassage(id), `passage:${id}`)} finish={{ read: () => Promise.resolve(null), back: { to: "/reading", label: "Back to Reading" } }} />;
};
