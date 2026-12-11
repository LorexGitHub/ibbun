// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Layout } from "@ibbun/ui";
import { StudyItemId } from "@ibbun/shared";
import type { DueResponse, ReviewPrompt, SubmitResponse } from "../contract.ts";
import { ReviewsScreen } from "./ReviewsScreen.tsx";

/** Frames run only when the test says so. */
let frames: FrameRequestCallback[] = [];
const frame = (now = 1000) =>
  act(() => {
    const due = frames;
    frames = [];
    due.forEach((f) => f(now));
  });

let reduced = true;
beforeEach(() => {
  frames = [];
  reduced = true;
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
  vi.stubGlobal("innerWidth", 320);
  vi.stubGlobal("innerHeight", 1000);
  // Read live: the sea keeps the query it made at mount and asks it every frame.
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return reduced && query.includes("reduced-motion");
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  // The stage is the whole 1000px window and no content has a size, so the surface sits exactly at the screen's level.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const height = this.matches(".app-main") ? 1000 : 0;
    return { left: 0, top: 0, width: 320, height, right: 320, bottom: height } as DOMRect;
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ID = StudyItemId.parse("00000000-0000-4000-8000-000000000001");
const prompt = (exampleId: string): ReviewPrompt => ({
  studyItemId: ID,
  exampleId,
  sentence: { before: "", target: "水", after: "。" },
  translationEn: null,
  japaneseExplanation: null,
  hint: null,
  facets: [{ facet: "cloze", answerData: { facet: "japanese", accepted: [{ id: "a", written: "水", reading: null, message: null }], alternates: [], knownWrong: [] } }],
});
const due = (...reviews: ReviewPrompt[]): DueResponse => ({ preferences: { convertRomaji: false, explanations: "english" }, reviews });
const verdict = (passed: boolean): SubmitResponse => ({ passed, facets: [{ facet: "cloze", outcome: passed ? "pass" : "fail" }] });

const session = (reviews: ReviewPrompt[], answers: boolean[], wrapUp = async () => due()) =>
  render(
    <Layout>
      <ReviewsScreen load={async () => due(...reviews)} submit={async () => verdict(answers.shift()!)} wrapUp={wrapUp} ghosts={async () => due()} />
    </Layout>,
  );

/** The front wave's heights, left to right. */
const heights = () =>
  document.querySelector(".tide-front")!.getAttribute("d")!.split(" L").slice(1, -1).map((p) => Number(p.split(" ")[1]));
/** Where the surface is after a frame, in px from the top of the 1000px stage. */
const surface = () => {
  frame();
  return heights()[0];
};
/** The screen sets its water in an effect after the answer renders, so wait for the surface to settle there. */
const settles = (y: number) => waitFor(() => expect(surface()).toBe(y));
/** The number printed on the surface, as the dry copy reads it out. */
const number = () => document.querySelector(".tide-dry")?.textContent;

const check = async (text: string) => {
  fireEvent.change(await screen.findByLabelText("Answer"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Check" }));
  await screen.findByRole("status");
};
const next = async () => fireEvent.click(await screen.findByRole("button", { name: "Next" }));

// Between low tide (0.36) and high tide (0.56) of a 1000px stage: all left is 440px down, half 540px, none 640px.
describe("the number on the surface", () => {
  it("is the Reviews left, falling with every answer, right or wrong, and the sea falls with it to low tide", async () => {
    session([prompt("a"), prompt("b")], [true, false]);
    await screen.findByLabelText("Answer");
    expect(number()).toBe("2");
    await settles(440);
    await check("水");
    expect(number()).toBe("1");
    await settles(540);
    await next();
    await screen.findByText("2 / 2");
    expect(number()).toBe("1");
    await check("ちがう");
    expect(number()).toBe("0");
    await settles(640);
    await next();
    await screen.findByRole("heading", { name: "Session complete." });
    await settles(640);
  });

  it("in Wrap-Up stays after a miss and falls after a right answer", async () => {
    session([prompt("a")], [false, false, true], async () => due(prompt("again")));
    await check("ちがう");
    await next();
    await screen.findByRole("heading", { name: "Wrap-Up" });
    expect(number()).toBe("1");
    await settles(440);
    await check("ちがう");
    expect(number()).toBe("1");
    await settles(440);
    await next();
    await check("水");
    expect(number()).toBe("0");
    await settles(640);
  });

  it("no longer says how many are left in words in Wrap-Up", async () => {
    session([prompt("a")], [false], async () => due(prompt("again")));
    await check("ちがう");
    await next();
    await screen.findByRole("heading", { name: "Wrap-Up" });
    expect(screen.queryByText(/to get right/)).toBeNull();
  });
});

describe("the swell", () => {
  /** How far the front wave swings, a fixed number of frames after the Learner answers (or does nothing). */
  const swingAfter = async (answer?: () => Promise<void>) => {
    session([prompt("a")], [answer === answerRight]);
    await screen.findByLabelText("Answer");
    // Every run starts its waves from the same water, so the runs differ only by the answer.
    await settles(440);
    reduced = false;
    for (let i = 0; i < 300; i++) frame(i * 16);
    await answer?.();
    for (let i = 300; i < 330; i++) frame(i * 16);
    const swing = Math.max(...heights()) - Math.min(...heights());
    cleanup();
    reduced = true;
    return swing;
  };
  const answerRight = () => check("水");
  const answerWrong = () => check("ちがう");
  const showAnswer = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Show answer" }));
    await screen.findByRole("status");
  };

  it("runs along the surface after a right answer, and not after a miss or Show answer", async () => {
    const calm = await swingAfter();
    expect(await swingAfter(answerRight)).toBeGreaterThan(calm * 1.2);
    expect(await swingAfter(answerWrong)).toBeCloseTo(calm, 0);
    expect(await swingAfter(showAnswer)).toBeCloseTo(calm, 0);
  });
});
