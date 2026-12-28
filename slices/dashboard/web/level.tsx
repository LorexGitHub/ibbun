import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { z } from "zod";
import { GrabCard, Loading, TableScreen } from "@ibbun/ui";
import type { JlptLevel } from "@ibbun/shared";
import { WayUp, type LevelStep } from "../contract.ts";
import "./level.css";

const NUMERAL: Record<JlptLevel, string> = { N5: "五", N4: "四", N3: "三", N2: "二", N1: "一" };

const LEVEL_OF_SLUG = { n5: "N5", n4: "N4", n3: "N3", n2: "N2", n1: "N1" } as const satisfies Record<string, JlptLevel>;
const LevelSlug = z.enum(["n5", "n4", "n3", "n2", "n1"]).transform((slug) => LEVEL_OF_SLUG[slug]);

const doneIn = ({ total, known, textsRead, started }: LevelStep) => {
  if (total === 0) return "No cards yet";
  if (!started) return "Not started";
  return `${known} of ${total} cards Known, ${textsRead} ${textsRead === 1 ? "story" : "stories"} read`;
};

const Doors = ({ level }: { level: JlptLevel }) => {
  const query = `?level=${level.toLowerCase()}`;
  return (
    <div className="way-doors">
      <Link to={`/learn${query}`} aria-label={`Learn ${level}`}>Learn</Link>
      <Link to={`/placement${query}`} aria-label={`Placement ${level}`}>Placement</Link>
    </div>
  );
};

const LEARNER_ACTS = ["wheel", "touchstart", "pointerdown", "keydown"];
const VISIBLE_STEPS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];

const Way = ({ step, here }: { step: LevelStep; here: boolean }) => {
  const box = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!here) return;
    const seen = new IntersectionObserver(
      ([box]) => {
        if (box!.intersectionRatio < 1) box!.target.scrollIntoView({ block: "nearest" });
      },
      { threshold: VISIBLE_STEPS },
    );
    const stop = () => seen.disconnect();
    // why: the rail and the fonts arrive after the first paint, and each can push the box out of view again.
    seen.observe(box.current!);
    for (const act of LEARNER_ACTS) window.addEventListener(act, stop, { passive: true });
    return () => {
      stop();
      for (const act of LEARNER_ACTS) window.removeEventListener(act, stop);
    };
  }, [here]);
  return (
    <li ref={box} className="way" aria-current={here || undefined}>
      <span className="way-card" aria-hidden="true">
        <GrabCard pattern={NUMERAL[step.level]} />
      </span>
      <div>
        <h2>{step.level}</h2>
        <p>{doneIn(step)}</p>
        <div className="way-line" aria-hidden="true">
          <span style={{ scale: `${step.known / Math.max(step.total, 1)} 1` }} />
        </div>
      </div>
      {step.total > 0 && <Doors level={step.level} />}
    </li>
  );
};

const Page = ({ children }: { children: ReactNode }) => (
  <TableScreen>
    <section aria-labelledby="way-title" className="way-up">
      <header>
        <h1 id="way-title">Your way up</h1>
        <Link to="/browse">Back to your cards</Link>
        <p>Five boxes, from N5 to N1.</p>
      </header>
      {children}
    </section>
  </TableScreen>
);

type Load = { state: "loading" } | { state: "failed"; status?: number } | { state: "ready"; levels: LevelStep[] };

const loadWayUp = async (): Promise<Load> => {
  const response = await fetch("/api/dashboard/levels", { credentials: "same-origin" });
  if (!response.ok) return { state: "failed", status: response.status };
  const parsed = WayUp.safeParse(await response.json());
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return { state: "ready", levels: parsed.data.levels };
};

const Told = ({ children }: { children: string }) => <p role="alert">{children}</p>;

const Boxes = ({ level }: { level: JlptLevel }) => {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  useEffect(() => {
    loadWayUp().then(setLoad, () => setLoad({ state: "failed" }));
  }, []);
  if (load.state === "loading") return <Loading status />;
  if (load.state === "failed") return <Told>{load.status === 401 ? "Log in to see your way up." : "Your way up didn't load. Try again in a moment."}</Told>;
  return (
    <ul aria-label="JLPT Levels" className="ways">
      {load.levels.map((step) => (
        <Way key={step.level} step={step} here={step.level === level} />
      ))}
    </ul>
  );
};

export const LevelScreen = () => {
  const { level: slug = "" } = useParams();
  const level = LevelSlug.safeParse(slug);
  return <Page>{level.success ? <Boxes level={level.data} /> : <Told>{`There is no level ${slug}. The levels run from N5 to N1.`}</Told>}</Page>;
};
