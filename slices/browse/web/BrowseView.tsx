import { Link } from "react-router";
import { Button, Input, Loading, Screen, STILL } from "@ibbun/ui";
import { JLPT_LEVELS } from "@ibbun/shared";
import type { JlptLevel, Mastery, Tile } from "../contract.ts";
import "./browse.css";

/** Lightest first: the order of the count line. */
export const MASTERIES: { value: Mastery; label: string }[] = [
  { value: "new", label: "New" },
  { value: "learning", label: "Learning" },
  { value: "relearning", label: "Relearning" },
  { value: "young", label: "Young" },
  { value: "mature", label: "Mature" },
];

export const masteryName = (mastery: Mastery) => MASTERIES.find((m) => m.value === mastery)!.label;

/** A plain level label, with no marker saying it is an estimate (docs/jlpt-levels.md#what-learners-see). */
export const levelLabel = (level: JlptLevel | null) => level || "Unlevelled";

export const itemPath = (id: string) => `/browse/items/${id}`;

const points = (n: number) => `${n} Grammar Point${n === 1 ? "" : "s"}`;

/** "12 Learning, 3 Young": every Mastery past New that the points hold. */
export const tally = (tiles: Tile[]) =>
  MASTERIES.slice(1)
    .map(({ value, label }) => ({ label, count: tiles.filter((t) => t.mastery === value).length }))
    .filter(({ count }) => count > 0)
    .map(({ label, count }) => `${count} ${label}`)
    .join(", ");

const LEVEL_TABS = JLPT_LEVELS.map((level) => ({ value: level, label: level }));

const LevelTabs = ({ level, onPick }: { level: JlptLevel; onPick: (level: JlptLevel) => void }) => (
  <div role="tablist" aria-label="JLPT Level" className="library-tabs">
    {LEVEL_TABS.map((tab) => (
      <button key={tab.value} type="button" role="tab" aria-selected={tab.value === level} onClick={() => onPick(tab.value)}>
        {tab.label}
      </button>
    ))}
  </div>
);

const Row = ({ tile, showLevel }: { tile: Tile; showLevel: boolean }) => (
  <li>
    <Link to={itemPath(tile.id)} className="point">
      <span lang="ja" className="point-pattern">
        {tile.label}
      </span>
      <span className="point-meaning">{tile.meaning}</span>
      {showLevel && <span className="point-level">{levelLabel(tile.level)}</span>}
      <span className="point-mastery" data-mastery={tile.mastery}>
        {masteryName(tile.mastery)}
      </span>
    </Link>
  </li>
);

type CountProps = { searching: boolean; level: JlptLevel; query: string; tiles: Tile[]; onQuery: (query: string) => void };

const Count = ({ searching, level, query, tiles, onQuery }: CountProps) => {
  if (!searching) {
    return <p className="library-count">{tiles.length === 0 ? `No Grammar Points at ${level} yet. Pick another level above.` : `${points(tiles.length)} at ${level}. ${tally(tiles) || "None started yet"}.`}</p>;
  }
  if (tiles.length === 0) {
    return (
      <p className="library-count">
        {`No Grammar Point matches "${query.trim()}". `}
        <Button onClick={() => onQuery("")}>Clear the search</Button>
      </p>
    );
  }
  return <p className="library-count">{`${points(tiles.length)} match "${query.trim()}".`}</p>;
};

export type BrowseViewProps = {
  level: JlptLevel;
  query: string;
  /** The Grammar Points to list: the level's, or the search's when something is typed. Null while loading. */
  tiles: Tile[] | null;
  message: string | null;
  onLevel: (level: JlptLevel) => void;
  onQuery: (query: string) => void;
};

/** The Library: search, then every Grammar Point of a level, or of the search, each with the Learner's Mastery. Still water: nothing here moves the sea. */
export const BrowseView = ({ level, query, tiles, message, onLevel, onQuery }: BrowseViewProps) => {
  const searching = query.trim() !== "";
  return (
    <Screen
      water={STILL}
      sky={
        <section aria-labelledby="browse-title" className="library">
          <h1 id="browse-title">Library</h1>
          <div className="library-bar">
            {!searching && <LevelTabs level={level} onPick={onLevel} />}
            <Input type="search" aria-label="Search" placeholder="Find a pattern, form or meaning" value={query} onChange={(e) => onQuery(e.target.value)} />
          </div>
          {message && <p role="status">{message}</p>}
          {tiles ? (
            <>
              <Count searching={searching} level={level} query={query} tiles={tiles} onQuery={onQuery} />
              <ul aria-label={searching ? "Search results" : `${level} Grammar Points`} className="points">
                {tiles.map((tile) => (
                  <Row key={tile.id} tile={tile} showLevel={searching} />
                ))}
              </ul>
            </>
          ) : (
            !message && <Loading />
          )}
        </section>
      }
    />
  );
};
