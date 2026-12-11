import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { StudyItemId } from "@ibbun/shared";
import { Loading, useLevelFilter } from "@ibbun/ui";
import { ItemPage, LevelList, SearchResults, type JlptLevel, type Tile } from "../contract.ts";
import { BrowseView } from "./BrowseView.tsx";
import { ItemView } from "./ItemView.tsx";

type Loaded<T> = { state: "loading" } | { state: "failed"; status: number } | { state: "ready"; value: T };

const useApi = <T,>(url: string, parse: (json: unknown) => T | null): Loaded<T> => {
  const [loaded, setLoaded] = useState<{ url: string; result: Loaded<T> } | null>(null);
  useEffect(() => {
    let live = true;
    const settle = (result: Loaded<T>) => {
      if (live) setLoaded({ url, result });
    };
    void fetch(url)
      .then(async (res) => {
        if (!res.ok) return settle({ state: "failed", status: res.status });
        const value = parse(await res.json());
        settle(value === null ? { state: "failed", status: res.status } : { state: "ready", value });
      })
      .catch(() => settle({ state: "failed", status: 0 }));
    return () => {
      live = false;
    };
  }, [url]);
  return loaded?.url === url ? loaded.result : { state: "loading" };
};

const loadFailure = (status: number) => (status === 401 ? "Log in to open the Library." : "The Library could not load this.");

const Item = ({ id }: { id: StudyItemId }) => {
  const loaded = useApi(`/api/browse/items/${id}`, (json) => {
    const page = ItemPage.safeParse(json);
    return page.success ? page.data : null;
  });
  if (loaded.state === "loading") return <Loading />;
  if (loaded.state === "failed") return <p role="status">{loaded.status === 404 ? "There is no such Grammar Point." : loadFailure(loaded.status)}</p>;
  return <ItemView page={loaded.value} />;
};

const useLevel = () => {
  const inAddress = useLevelFilter();
  const [level, setLevel] = useState<JlptLevel>(inAddress || "N5");
  useEffect(() => {
    if (inAddress) setLevel(inAddress);
  }, [inAddress]);
  return [level, setLevel] as const;
};

export const BrowseScreen = () => {
  const [level, setLevel] = useLevel();
  const [query, setQuery] = useState("");
  const typed = query.trim();
  const loaded = useApi<Tile[]>(typed ? `/api/browse/search?q=${encodeURIComponent(typed)}` : `/api/browse/levels/${level}`, (json) => {
    const list = (typed ? SearchResults : LevelList).safeParse(json);
    return list.success ? list.data.items : null;
  });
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

export const ItemScreen = () => {
  const id = StudyItemId.safeParse(useParams().id);
  return id.success ? <Item id={id.data} /> : <p role="status">There is no such Grammar Point.</p>;
};
