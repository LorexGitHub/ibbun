import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Loading, State, TableScreen, useLeaveBy, useLevelFilter, type WayOut } from "@ibbun/ui";
import type { EpisodeLists, MarkRequest, TextView } from "../contract.ts";
import { loadBatchText, loadEpisodes, loadPassage, lookUp, markRead, saveMark } from "./api.ts";
import { EpisodeList } from "./EpisodeList.tsx";
import { TextReader } from "./TextReader.tsx";
import { t } from "./words.ts";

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
    <State mark="読" heading={inline ? 3 : 2} inline={inline} title={t("This did not load")} fact={t("Check your connection, then try again.")} onRetry={loaded.retry} />
  );
  return inline ? note : <TableScreen>{note}</TableScreen>;
};

export const EpisodesScreen = () => {
  const level = useLevelFilter();
  return <Shown<EpisodeLists> loaded={useLoaded(loadEpisodes, "episodes")}>{(lists) => <EpisodeList key={level} lists={lists} level={level} />}</Shown>;
};

const allStories = (): WayOut => ({ to: "/reading", label: t("All stories") });

const nothingToSave = () => Promise.resolve();

type TextShownProps = { loaded: Loaded<TextView>; way: WayOut; onMark?: ((mark: MarkRequest) => Promise<void>) | null; onRead?: () => Promise<unknown> };

export const TextShown = ({ loaded, way, onMark = null, onRead = nothingToSave }: TextShownProps) => {
  const navigate = useNavigate();
  useLeaveBy(way);
  return <Shown loaded={loaded}>{(text) => <TextReader text={text} onLookup={lookUp} onMark={onMark} onRead={onRead} onDone={() => navigate(way.to)} />}</Shown>;
};

export const BatchTextScreen = () => {
  const { id = "" } = useParams();
  return <TextShown loaded={useLoaded(() => loadBatchText(id), `batch:${id}`)} way={allStories()} onMark={(mark) => saveMark(id, mark)} onRead={() => markRead(id)} />;
};

export const PassageScreen = () => {
  const { id = "" } = useParams();
  return <TextShown loaded={useLoaded(() => loadPassage(id), `passage:${id}`)} way={allStories()} />;
};
