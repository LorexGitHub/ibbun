import { useHome } from "@ibbun/ui";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { z } from "zod";
import { Today, type Unread } from "../contract.ts";
import "./next-up.css";

const TODAY = "/api/dashboard/today";

export const openingReads = () => [TODAY];

const loadToday = async (): Promise<Today> => {
  const response = await fetch(TODAY, { credentials: "same-origin" });
  if (!response.ok) throw new Error(`today answered ${response.status}`);
  const parsed = Today.safeParse(await response.json());
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return parsed.data;
};

const Story = ({ next }: { next: Unread["next"] }) =>
  next && (
    <Link className="slip slip-story" to={`/reading/texts/${next.id}`}>
      <small>Unread story</small>
      <strong lang={next.title ? "ja" : undefined}>{next.title || `Read episode ${next.episode}`}</strong>
    </Link>
  );

const learnLabel = (count: number) => (count === 0 ? "Today's new cards are done" : `Learn ${count} new ${count === 1 ? "card" : "cards"}`);

const learnNote = ({ streakDays, batchSize }: Today) => {
  if (streakDays > 1) return `${streakDays} days in a row`;
  return batchSize === 0 ? "Learn" : "Next batch";
};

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
      <Story next={today.unread.next} />
      <Link className="slip slip-learn" to="/learn">
        <small>{learnNote(today)}</small>
        <strong>{learnLabel(today.batchSize)}</strong>
      </Link>
    </nav>
  );
};
