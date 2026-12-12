export type Tally = { done: number; right: number };

export const tallied = (tally: Tally, passed: boolean): Tally => ({ done: tally.done + 1, right: passed ? tally.right + 1 : tally.right });

const two = (n: number) => String(n).padStart(2, "0");

export const clearUntil = (nextDue: string | null | undefined, now: Date): string | null => {
  if (!nextDue) return null;
  const at = new Date(nextDue);
  const time = `${two(at.getHours())}:${two(at.getMinutes())}`;
  const day = `${at.toLocaleString("en", { month: "short" })} ${at.getDate()}, `;
  return `Clear until ${at.toDateString() === now.toDateString() ? "" : day}${time}`;
};

export type Door = { href: string; label: string; note: string };

const LEARN: Door = { href: "/learn", label: "Learn", note: "New Study Items" };
const READING: Door = { href: "/reading", label: "Reading", note: "Stories from what you know" };

export const doorsAfter = (lapses: string[]): Door[] =>
  lapses.length
    ? [{ href: `/cram?items=${lapses.join(",")}`, label: "Cram the Lapses", note: `${lapses.length} from this session` }, LEARN, READING]
    : [LEARN, READING];
