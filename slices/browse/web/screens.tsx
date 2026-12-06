import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { Loading, useLevelFilter } from "@ibbun/ui";
import { ItemPage, LevelList, SearchResults, type JlptLevel, type Tile } from "../contract.ts";
import { BrowseView } from "./BrowseView.tsx";
import { ItemView } from "./ItemView.tsx";

type Loaded<T> = { state: "loading" } | { state: "failed"; status: number } | { state: "ready"; value: T };

/** Fetches `url` and parses it; refetches when `url` changes, and drops a reply that arrives late. */
const useApi = <T,>(url: string, parse: (json: unknown) => T): Loaded<T> => {
  const [loaded, setLoaded] = useState<{ url: string; result: Loaded<T> } | null>(null);
  useEffect(() => {
    let live = true;
    void fetch(url).then(async (res) => {
      const result: Loaded<T> = res.ok ? { state: "ready", value: parse(await res.json()) } : { state: "failed", status: res.status };
      if (live) setLoaded({ url, result });
    });
    return () => {
      live = false;
    };
  }, [url]);
  return loaded?.url === url ? loaded.result : { state: "loading" };
};

const loadFailure = (status: number) => (status === 401 ? "Log in to open the Library." : "The Library could not load this.");

/** One Grammar Point: its page. */
const Item = ({ id }: { id: string }) => {
  const loaded = useApi(`/api/browse/items/${encodeURIComponent(id)}`, (json) => ItemPage.parse(json));
  if (loaded.state === "loading") return <Loading />;
  if (loaded.state === "failed") return <p role="status">{loaded.status === 404 ? "There is no such Grammar Point." : loadFailure(loaded.status)}</p>;
  return <ItemView page={loaded.value} />;
};

/** The Library starts at the level in the address, and follows it when the header's level filter moves. */
const useLevel = () => {
  const inAddress = useLevelFilter();
  const [level, setLevel] = useState<JlptLevel>(inAddress || "N5");
  useEffect(() => {
    if (inAddress) setLevel(inAddress);
  }, [inAddress]);
  return [level, setLevel] as const;
};

/** What is typed is searched on the server, across every level; nothing typed lists the level. */
export const BrowseScreen = () => {
  const [level, setLevel] = useLevel();
  const [query, setQuery] = useState("");
  const typed = query.trim();
  const loaded = useApi<Tile[]>(typed ? `/api/browse/search?q=${encodeURIComponent(typed)}` : `/api/browse/levels/${level}`, (json) =>
    typed ? SearchResults.parse(json).items : LevelList.parse(json).items,
  );
  return (
    <BrowseView
      level={level}
      query={query}
      tiles={loaded.state === "ready" ? loaded.value : null}
      message={loaded.state === "failed" ? loadFailure(loaded.status) : null}
      onLevel={setLevel}
      onQuery={setQuery}
    />
  );
};

export const ItemScreen = () => <Item id={useParams().id || ""} />;
