import { Link } from "react-router";
import { glossOf } from "@ibbun/content-graph/pattern";
import { Button, Input, Loading, TableScreen } from "@ibbun/ui";
import { JLPT_LEVELS } from "@ibbun/shared";
import { SEARCH_MAX, type JlptLevel, type Mastery, type Tile } from "../contract.ts";
import { leave } from "./flight.ts";
import { PatternCard } from "./PatternCard.tsx";
import "./browse.css";
import { t } from "./words.ts";

export const MASTERIES = [
  { value: "new", label: "New" },
  { value: "learning", label: "Learning" },
  { value: "relearning", label: "Relearning" },
  { value: "young", label: "Young" },
  { value: "mature", label: "Mature" },
] as const satisfies readonly { value: Mastery; label: string }[];

export const masteryName = (mastery: Mastery) => t(MASTERIES.find((m) => m.value === mastery)!.label);

export const levelLabel = (level: JlptLevel | null) => level || t("Unlevelled");

export const itemPath = (id: string) => `/browse/items/${id}`;

const points = (n: number) => t(n === 1 ? "{n} Grammar Point" : "{n} Grammar Points", { n });

const LEVEL_TABS = JLPT_LEVELS.map((level) => ({ value: level, label: level }));

const LevelTabs = ({ level, onPick }: { level: JlptLevel; onPick: (level: JlptLevel) => void }) => (
  <div role="tablist" aria-label={t("JLPT Level")} className="box-levels">
    {LEVEL_TABS.map((tab) => (
      <button key={tab.value} type="button" role="tab" aria-selected={tab.value === level} onClick={() => onPick(tab.value)}>
        {tab.label}
      </button>
    ))}
  </div>
);

const isDown = (tile: Tile) => tile.mastery === "new";

const cardIn = (link: HTMLElement) => link.querySelector(".pattern-card")!;

const Held = ({ tile, level }: { tile: Tile; level: boolean | undefined }) => {
  const down = isDown(tile);
  return (
    <li>
      <Link to={itemPath(tile.id)} className="held" data-mastery={tile.mastery} onClick={(e) => leave({ id: tile.id, pattern: tile.pattern, down }, cardIn(e.currentTarget))}>
        <PatternCard id={tile.id} pattern={tile.pattern} down={down} />
        <span className="held-text">
          <strong lang="ja">{tile.label}</strong> {level && tile.meaning && <span className="held-meaning" title={tile.meaning}>{glossOf(tile.meaning)}</span>}
          <small>{level ? `${levelLabel(tile.level)}, ${masteryName(tile.mastery)}` : masteryName(tile.mastery)}</small>
        </span>
      </Link>
    </li>
  );
};

const Cards = ({ name, tiles, level, box }: { name: string; tiles: Tile[]; level?: boolean; box?: boolean }) => (
  <ul aria-label={name} className={box ? "box-cards" : "shelf"}>
    {tiles.map((tile) => (
      <Held key={tile.id} tile={tile} level={level} />
    ))}
  </ul>
);

const PARTS = [
  { name: "Learning", holds: ["learning", "relearning"], box: true },
  { name: "Young", holds: ["young"], box: true },
  { name: "Mature", holds: ["mature"], box: true },
  { name: "New, still face down", holds: ["new"], box: false },
] as const satisfies readonly { name: string; holds: Mastery[]; box: boolean }[];

const Box = ({ tiles }: { tiles: Tile[] }) =>
  PARTS.map(({ name, holds, box }) => ({ name: t(name), box, held: tiles.filter((tile) => holds.some((mastery) => mastery === tile.mastery)) }))
    .filter(({ held }) => held.length > 0)
    .map(({ name, box, held }) => (
      <section key={name} className={box ? "box-part" : "box-new"}>
        <h2>
          {name} <span>{held.length}</span>
        </h2>
        <Cards name={name} tiles={held} box={box} />
      </section>
    ));

type CountProps = { searching: boolean; level: JlptLevel; query: string; tiles: Tile[]; onQuery: (query: string) => void };

const Count = ({ searching, level, query, tiles, onQuery }: CountProps) => {
  if (!searching) {
    return <p className="box-count">{tiles.length === 0 ? t("No Grammar Points at {level} yet. Pick another level above.", { level }) : t("{points} at {level}.", { points: points(tiles.length), level })}</p>;
  }
  if (tiles.length === 0) {
    return (
      <p className="box-count">
        {t('No Grammar Point matches "{query}".', { query: query.trim() })}{" "}
        <Button onClick={() => onQuery("")}>{t("Clear the search")}</Button>
      </p>
    );
  }
  return <p className="box-count">{t('{points} match "{query}".', { points: points(tiles.length), query: query.trim() })}</p>;
};

export type BrowseViewProps = {
  level: JlptLevel;
  query: string;
  tiles: Tile[] | null;
  message: string | null;
  onLevel: (level: JlptLevel) => void;
  onQuery: (query: string) => void;
};

const WAYS = [
  { to: "/cram", name: "Cram" },
  { to: "/placement", name: "Placement" },
] as const;

const Ways = ({ level }: { level: JlptLevel }) => (
  <nav aria-label={t("From your cards")} className="box-ways">
    <Link to={`/level/${level.toLowerCase()}`}>{t("Your way up")}</Link>
    {WAYS.map(({ to, name }) => (
      <Link key={to} to={to}>
        {t(name)}
      </Link>
    ))}
  </nav>
);

export const BrowseView = ({ level, query, tiles, message, onLevel, onQuery }: BrowseViewProps) => {
  const searching = query.trim() !== "";
  return (
    <TableScreen>
      <section aria-labelledby="browse-title" className="card-box">
        <header>
          <h1 id="browse-title">{t("Your cards")}</h1>
          <Ways level={level} />
          <div className="box-tools">
            {!searching && <LevelTabs level={level} onPick={onLevel} />}
            <Input type="search" maxLength={SEARCH_MAX} aria-label={t("Search")} placeholder={t("Pattern or meaning")} value={query} onChange={(e) => onQuery(e.target.value)} />
          </div>
        </header>
        {message && <p role="status">{message}</p>}
        {tiles ? (
          <>
            <Count searching={searching} level={level} query={query} tiles={tiles} onQuery={onQuery} />
            {searching ? <Cards name={t("Search results")} tiles={tiles} level /> : <Box tiles={tiles} />}
          </>
        ) : (
          !message && <Loading />
        )}
      </section>
    </TableScreen>
  );
};
