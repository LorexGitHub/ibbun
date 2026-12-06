import type { Today } from "../contract.ts";

export type Step = { href: string; label: string };

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** The next steps that apply, first to last: Start Reviews, then Read episode N, then Learn a batch. Learning always applies. */
export const nextSteps = ({ due, unread, batchSize }: Pick<Today, "due" | "unread" | "batchSize">): Step[] => [
  ...(due > 0 ? [{ href: "/reviews", label: "Start Reviews" }] : []),
  ...(unread.next ? [{ href: `/reading/texts/${unread.next.id}`, label: `Read episode ${unread.next.episode}` }] : []),
  { href: "/learn", label: `Learn ${batchSize} new` },
];

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** "in 5 hours": how long until `nextDue`, in the largest whole unit and never less than a minute. */
export const comesDueIn = (nextDue: string, now: Date): string => {
  const ms = Math.max(new Date(nextDue).getTime() - now.getTime(), MINUTE_MS);
  if (ms >= DAY_MS) return `in ${count(Math.floor(ms / DAY_MS), "day")}`;
  if (ms >= HOUR_MS) return `in ${count(Math.floor(ms / HOUR_MS), "hour")}`;
  return `in ${count(Math.floor(ms / MINUTE_MS), "minute")}`;
};
