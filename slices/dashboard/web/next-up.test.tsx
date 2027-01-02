// why: @vitest-environment happy-dom renders React
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { HomeContext } from "@ibbun/ui";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Today } from "../contract.ts";
import { widgets } from "./index.ts";
import { NextUp } from "./next-up.tsx";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const today: Today = {
  due: 0,
  nextDue: null,
  unread: { next: { id: "t-4", episode: 4, title: "朝のお茶", opening: "たろうはお茶を飲みました。" }, more: 2 },
  streakDays: 12,
  levels: [],
  batchSize: 5,
};

const show = (body: unknown, status = 200) => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
  const waiting = vi.fn();
  render(
    <HomeContext value={{ resting: true, beside: null, begin: () => undefined, waiting }}>
      <NextUp />
    </HomeContext>,
    { wrapper: MemoryRouter },
  );
  return waiting;
};
const links = async () => {
  await screen.findByRole("navigation", { name: "Next up" });
  return screen.getAllByRole("link").map((a) => [a.getAttribute("href"), a.textContent]);
};

describe("NextUp", () => {
  it("stands beside the mat on Today", () => expect(widgets).toMatchObject([{ slot: "home-beside", component: NextUp }]));

  it("names the one read it opens with", async () => {
    show(today);
    await links();
    expect(vi.mocked(fetch).mock.calls.map(([path]) => path)).toEqual(widgets[0]!.reads!({ search: "", params: {} }));
  });

  it("offers the oldest Unread text by its title, then the next batch", async () => {
    const waiting = show(today);
    expect(await links()).toEqual([
      ["/reading/texts/t-4", "Unread story朝のお茶"],
      ["/learn", "12 days in a rowLearn 5 new cards"],
    ]);
    expect(screen.getByText("朝のお茶").lang).toBe("ja");
    expect(waiting).toHaveBeenCalledExactlyOnceWith({ "/learn": 5, "/reading": 3 });
  });

  it("names a text by its episode when it has no title", async () => {
    show({ ...today, unread: { next: { id: "t-9", episode: 9, title: "", opening: "" }, more: 0 } });
    expect((await links())[0]).toEqual(["/reading/texts/t-9", "Unread storyRead episode 9"]);
    expect(screen.getByText("Read episode 9").lang).toBe("");
  });

  it("offers only the batch when no text waits, and does not call one day a streak", async () => {
    const waiting = show({ ...today, unread: { next: null, more: 0 }, streakDays: 1 });
    expect(await links()).toEqual([["/learn", "Next batchLearn 5 new cards"]]);
    expect(waiting).toHaveBeenCalledWith({ "/learn": 5, "/reading": 0 });
  });

  it("speaks of one card when the batch holds one", async () => {
    show({ ...today, batchSize: 1 });
    expect((await links())[1]![1]).toContain("Learn 1 new card");
    expect((await links())[1]![1]).not.toContain("cards");
  });

  it("says the day's new cards are done when none are left", async () => {
    const waiting = show({ ...today, batchSize: 0 });
    expect((await links())[1]).toEqual(["/learn", "12 days in a rowToday's new cards are done"]);
    expect(waiting).toHaveBeenCalledExactlyOnceWith({ "/learn": 0, "/reading": 3 });
  });

  it("does not announce a next batch when the day's new cards are done", async () => {
    show({ ...today, streakDays: 0, batchSize: 0 });
    expect((await links())[1]).toEqual(["/learn", "LearnToday's new cards are done"]);
  });

  it("shows nothing until it knows", () => {
    show(today);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["the API fails", today, 500],
    ["the answer has an unknown field", { ...today, extra: 1 }, 200],
  ])("says so when %s", async (_, body, status) => {
    const waiting = show(body, status);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Your next text and batch didn't load. Reload to try again."));
    expect(waiting).not.toHaveBeenCalled();
  });
});
