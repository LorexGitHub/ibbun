import { useHome } from "@ibbun/ui";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { z } from "zod";
import { Today, type Unread } from "../contract.ts";
import "./next-up.css";

const loadToday = async (): Promise<Today> => {
  const response = await fetch("/api/dashboard/today", { credentials: "same-origin" });
  if (!response.ok) throw new Error(`today answered ${response.status}`);
  const parsed = Today.safeParse(await response.json());
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return parsed.data;
};

const Episode = ({ next }: { next: Unread["next"] }) =>
  next && (
    <Link className="slip slip-text" to={`/reading/texts/${next.id}`}>
      <small>Episode {next.episode}, written for you</small>
      <strong lang={next.title ? "ja" : undefined}>{next.title || `Read episode ${next.episode}`}</strong>
      {next.opening && <span lang="ja">{next.opening}</span>}
    </Link>
  );

const waitingIn = ({ unread, batchSize }: Today) => ({ "/learn": batchSize, "/reading": unread.next ? unread.more + 1 : 0 });

export const NextUp = () => {
  const { waiting } = useHome();
  const [today, setToday] = useState<Today>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    loadToday().then(
      (loaded) => {
        setToday(loaded);
        waiting(waitingIn(loaded));
      },
      () => setFailed(true),
    );
  }, [waiting]);
  if (failed) return <p role="alert">Your next text and batch didn't load. Reload to try again.</p>;
  if (!today) return null;
  return (
    <nav aria-label="Next up" className="slips">
      <Episode next={today.unread.next} />
      <Link className="slip" to="/learn">
        <small>{today.streakDays > 1 ? `${today.streakDays} days in a row` : "Next batch"}</small>
        <strong>Learn {today.batchSize} new</strong>
        <span>Grammar Points</span>
      </Link>
    </nav>
  );
};
