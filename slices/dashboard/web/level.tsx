import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { buttonClass, Screen } from "@ibbun/ui";
import { LevelPage, type Mastery } from "../contract.ts";
import { levelDoors } from "./doors.ts";
import { waterFor } from "./gauge.ts";
import { percentKnown } from "./path.ts";
import "./level.css";
import { Loading } from "@ibbun/ui";

/** The Grammar track's count, or, when the level has none of it yet, where to look instead. */
const TrackCount = ({ mastery, level }: { mastery: Mastery; level: string }) =>
  mastery.total ? (
    <small>
      {mastery.known} of {mastery.total} Known · {percentKnown(mastery)}%
    </small>
  ) : (
    <small>
      None at {level} yet · <Link to="/browse">Look in the Library</Link>
    </small>
  );

export const LevelView = ({ page }: { page: LevelPage }) => {
  const doors = levelDoors(page);
  const first = doors[0]!;
  return (
    <Screen
      water={waterFor(page.due)}
      sky={
        <div className="level-sky">
          <p className="caps">JLPT Level</p>
          <h1 className="level-name">{page.level}</h1>
        </div>
      }
      surface={
        <p className="level-due">
          {page.due}
          <small> due</small>
        </p>
      }
      seabed={
        <Link className={buttonClass({ variant: "primary", big: true })} to={first.href}>
          {first.label} <span aria-hidden>→</span>
        </Link>
      }
      secondary={
        <div className="level-more">
          <ul className="level-tracks" aria-label="Progress">
            <li>
              <b>Grammar</b>
              <span className="level-bar" aria-hidden>
                <span style={{ width: `${percentKnown(page.grammarPoint)}%` }} />
              </span>
              <TrackCount mastery={page.grammarPoint} level={page.level} />
            </li>
            <li className="plain">
              <b>Texts</b>
              <small>{page.textsRead} read</small>
            </li>
          </ul>
          <nav className="level-doors" aria-label={`Doors at ${page.level}`}>
            {doors.map((door) => (
              <Link key={door.label} className="level-door" to={door.href}>
                <span className="jp" lang="ja" aria-hidden>
                  {door.glyph}
                </span>
                <b>{door.label}</b>
                <small>{door.note}</small>
              </Link>
            ))}
          </nav>
        </div>
      }
    />
  );
};

type Load = { state: "loading" } | { state: "failed"; status?: number } | { state: "ready"; page: LevelPage };

const loadLevel = async (slug: string): Promise<Load> => {
  const response = await fetch(`/api/dashboard/levels/${slug}`, { credentials: "same-origin" });
  if (!response.ok) return { state: "failed", status: response.status };
  return { state: "ready", page: LevelPage.parse(await response.json()) };
};

const failure = (status: number | undefined, name: string) =>
  status === 404 ? `There is no level ${name}. The levels run from N5 to N1.` : status === 401 ? `Log in to see ${name}.` : `${name} didn't load. Try again in a moment.`;

const LevelLoader = ({ slug }: { slug: string }) => {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const name = slug.toUpperCase();
  useEffect(() => {
    loadLevel(slug).then(setLoad, () => setLoad({ state: "failed" }));
  }, [slug]);
  if (load.state === "loading") return <Loading status>Loading {name}…</Loading>;
  if (load.state === "ready") return <LevelView page={load.page} />;
  return (
    <div className="level-page">
      <p role="alert">{failure(load.status, name)}</p>
      <Link to="/">Back to Today</Link>
    </div>
  );
};

/** One JLPT Level's own page at `/level/n5`: its name, the Grammar progress, the texts read, and its doors. */
export const LevelScreen = () => {
  const { level = "" } = useParams();
  // Keyed by level, so moving from one level to another starts over instead of showing the last one
  return <LevelLoader key={level} slug={level} />;
};
