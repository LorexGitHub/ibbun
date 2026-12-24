import { z } from "zod";
import NumberFlow from "@number-flow/react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { buttonClass, Loading, openGoTo, Screen } from "@ibbun/ui";
import { Today } from "../contract.ts";
import { levelHref } from "./doors.ts";
import { waterFor } from "./gauge.ts";
import { levelNote, pathRows } from "./path.ts";
import { comesDueIn, nextSteps } from "./steps.ts";
import { TodayPrototype } from "./prototype/TodayPrototype.tsx";
import "./today.css";

const greeting = (hour: number) => (hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const rolls = () =>
  typeof CSS !== "undefined" && CSS.supports?.("line-height", "mod(1,1)") && !matchMedia("(prefers-reduced-motion: reduce)").matches;

export const useRollUp = (value: number) => {
  const [shown, setShown] = useState(() => (rolls() ? 0 : value));
  useEffect(() => setShown(value), [value]);
  return shown;
};

const DueLines = ({ today, now }: { today: Today; now: Date }) =>
  today.due > 0 ? (
    <p className="today-line">{today.due === 1 ? "review waits for you." : "reviews wait for you."}</p>
  ) : (
    <>
      <p className="today-line">No Reviews are due.</p>
      <p className="today-breakdown">
        {today.nextDue ? `Your next Reviews come due ${comesDueIn(today.nextDue, now)}.` : "Learn a batch and its Reviews will come due here."}
      </p>
    </>
  );

const UnreadLine = ({ unread }: { unread: Today["unread"] }) =>
  unread.next && (
    <p className="today-unread">
      <a href={`/reading/texts/${unread.next.id}`}>
        Episode {unread.next.episode} waits{unread.next.title && `: ${unread.next.title}`} →
      </a>
      {unread.more > 0 && <span> +{unread.more} more</span>}
    </p>
  );

export const TodayHero = ({ today, hour, now = new Date() }: { today: Today; hour: number; now?: Date }) => {
  const { due, streakDays } = today;
  const count = useRollUp(due);
  const [primary, secondary] = nextSteps(today);
  return (
    <Screen
      water={waterFor(due)}
      sky={
        <div className="today-sky">
          <p className="caps">
            {greeting(hour)}
            {streakDays > 0 && ` · ${plural(streakDays, "day")} in a row`}
          </p>
          <DueLines today={today} now={now} />
          <button type="button" className="today-search" onClick={openGoTo}>
            <span lang="ja" aria-hidden>探</span>
            Where to? Reviews, reading, the Library…
            <kbd>Ctrl K</kbd>
          </button>
        </div>
      }
      surface={
        <h1 className="today-count">
          <NumberFlow value={count} spinTiming={{ duration: 1100, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }} />
          <span className="visually-hidden"> {due === 1 ? "review" : "reviews"} due</span>
        </h1>
      }
      seabed={
        <>
          <UnreadLine unread={today.unread} />
          <a className={buttonClass({ variant: "primary", big: true })} href={primary!.href}>
            {primary!.label} <span aria-hidden>→</span>
          </a>
        </>
      }
      secondary={
        <>
          {secondary && (
            <a className={buttonClass({ big: true })} href={secondary.href}>
              {secondary.label}
            </a>
          )}
          <MasteryByLevel levels={today.levels} />
        </>
      }
    />
  );
};

export const MasteryByLevel = ({ levels }: { levels: Today["levels"] }) => {
  const rows = pathRows(levels);
  const nowIndex = rows.findIndex((r) => r.stage === "now");
  const now = rows[nowIndex];
  const last = rows.at(-1)?.level;
  const reached = now ? (nowIndex + now.percent / 100) / Math.max(1, rows.length - 1) : 1;
  return (
    <section className="path" aria-labelledby="path-heading">
      <h2 id="path-heading" className="visually-hidden">Your way up to {last}</h2>
      <p className="visually-hidden">{now ? `You're ${now.percent}% through ${now.level}, and nothing is locked.` : "Every level is settled."}</p>
      <div className="levels-track">
        <span className="levels-line" aria-hidden />
        <span className="levels-fill" aria-hidden style={{ width: `${Math.min(1, reached) * 100}%` }} />
        <ol className="levels">
          {rows.map((row) => (
            <li key={row.level} className={`level ${row.stage}`}>
              <Link to={levelHref(row.level)}>
                <span className="level-dot" aria-hidden />
                <b>{row.level}</b>
                <small>{levelNote(row)}</small>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

type Load = { state: "loading" } | { state: "failed"; loggedOut: boolean } | { state: "ready"; today: Today };

const loadToday = async (): Promise<Load> => {
  const response = await fetch("/api/dashboard/today", { credentials: "same-origin" });
  if (!response.ok) return { state: "failed", loggedOut: response.status === 401 };
  const parsed = Today.safeParse(await response.json());
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return { state: "ready", today: parsed.data };
};

export const TodayWidget = () => {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  useEffect(() => {
    loadToday().then(setLoad, () => setLoad({ state: "failed", loggedOut: false }));
  }, []);
  if (load.state === "loading") return <Loading status>Loading your day…</Loading>;
  if (load.state === "failed") return <p role="alert">{load.loggedOut ? "Log in to see your day." : "Your day didn't load. Try again in a moment."}</p>;
  if (import.meta.env?.DEV) return <TodayPrototype today={load.today} />;
  return <TodayHero today={load.today} hour={new Date().getHours()} />;
};
