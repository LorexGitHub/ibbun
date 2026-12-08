import { describe, expect, it } from "vitest";
import type { Today } from "../contract.ts";
import { comesDueIn, nextSteps } from "./steps.ts";

const episode = { id: "t-4", episode: 4, title: "Morning tea" };
const waiting = (over: Partial<Pick<Today, "due" | "unread" | "batchSize">> = {}) => ({ due: 0, unread: { next: null, more: 0 }, batchSize: 5, ...over });

describe("nextSteps", () => {
  it("puts Start Reviews first while any Review is due, then the Unread episode, then a Learn batch", () => {
    expect(nextSteps(waiting({ due: 3, unread: { next: episode, more: 0 } }))).toEqual([
      { href: "/reviews", label: "Start Reviews" },
      { href: "/reading/texts/t-4", label: "Read episode 4" },
      { href: "/learn", label: "Learn 5 new" },
    ]);
  });

  it("puts the Unread episode first once no Review is due", () => {
    expect(nextSteps(waiting({ unread: { next: episode, more: 2 } })).map((s) => s.label)).toEqual(["Read episode 4", "Learn 5 new"]);
  });

  it("puts a Learn batch first when nothing is due and nothing is Unread, sized as the Learner set it", () => {
    expect(nextSteps(waiting({ batchSize: 8 }))).toEqual([{ href: "/learn", label: "Learn 8 new" }]);
  });

  it("offers Reviews and a Learn batch when nothing is Unread", () => {
    expect(nextSteps(waiting({ due: 1 })).map((s) => s.label)).toEqual(["Start Reviews", "Learn 5 new"]);
  });
});

describe("comesDueIn", () => {
  const NOW = new Date("2026-03-10T18:00:00Z");
  const after = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
  const MIN = 60_000;
  const HOUR = 60 * MIN;

  it("counts minutes inside the hour", () => {
    expect(comesDueIn(after(40 * MIN), NOW)).toBe("in 40 minutes");
    expect(comesDueIn(after(MIN), NOW)).toBe("in 1 minute");
  });

  it("rounds a time that is already here or under a minute away up to one minute", () => {
    expect(comesDueIn(after(10_000), NOW)).toBe("in 1 minute");
  });

  it("counts hours inside the day", () => {
    expect(comesDueIn(after(HOUR), NOW)).toBe("in 1 hour");
    expect(comesDueIn(after(5 * HOUR + 20 * MIN), NOW)).toBe("in 5 hours");
  });

  it("counts days from a day on", () => {
    expect(comesDueIn(after(24 * HOUR), NOW)).toBe("in 1 day");
    expect(comesDueIn(after(3 * 24 * HOUR + 2 * HOUR), NOW)).toBe("in 3 days");
  });
});
