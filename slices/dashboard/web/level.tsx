import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { z } from "zod";
import { buttonClass, Screen } from "@ibbun/ui";
import type { JlptLevel } from "@ibbun/shared";
import { LevelPage, type Mastery } from "../contract.ts";
import { levelDoors } from "./doors.ts";
import { waterFor } from "./gauge.ts";
import { percentKnown } from "./path.ts";
import "./level.css";
import { Loading } from "@ibbun/ui";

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

const LEVEL_OF_SLUG = { n5: "N5", n4: "N4", n3: "N3", n2: "N2", n1: "N1" } as const satisfies Record<string, JlptLevel>;
const LevelSlug = z.enum(["n5", "n4", "n3", "n2", "n1"]).transform((slug) => LEVEL_OF_SLUG[slug]);

type Load = { state: "loading" } | { state: "failed"; status?: number } | { state: "ready"; page: LevelPage };

const loadLevel = async (level: JlptLevel): Promise<Load> => {
  const response = await fetch(`/api/dashboard/levels/${level}`, { credentials: "same-origin" });
  if (!response.ok) return { state: "failed", status: response.status };
  const parsed = LevelPage.safeParse(await response.json());
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return { state: "ready", page: parsed.data };
};

const failure = (status: number | undefined, name: string) =>
  status === 404 ? `There is no level ${name}. The levels run from N5 to N1.` : status === 401 ? `Log in to see ${name}.` : `${name} didn't load. Try again in a moment.`;

const LevelLoader = ({ slug }: { slug: string }) => {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const level = LevelSlug.safeParse(slug);
  const name = level.success ? level.data : slug;
  useEffect(() => {
    if (!level.success) return;
    loadLevel(level.data).then(setLoad, () => setLoad({ state: "failed" }));
  }, [level.success, level.data]);
  if (!level.success) return <LevelFailure status={404} name={name} />;
  if (load.state === "loading") return <Loading status>Loading {name}…</Loading>;
  if (load.state === "ready") return <LevelView page={load.page} />;
  return <LevelFailure status={load.status} name={name} />;
};

const LevelFailure = ({ status, name }: { status: number | undefined; name: string }) => (
  <div className="level-page">
    <p role="alert">{failure(status, name)}</p>
    <Link to="/">Back to Today</Link>
  </div>
);

export const LevelScreen = () => {
  const { level = "" } = useParams();
  return <LevelLoader key={level} slug={level} />;
};
