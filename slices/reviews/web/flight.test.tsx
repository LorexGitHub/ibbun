// why: @vitest-environment happy-dom renders React
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudyItemId } from "@ibbun/shared";
import type { AnswerMode, ReviewPrompt } from "../contract.ts";
import { parsed } from "../parse.ts";
import { path } from "./flight.ts";
import { ReviewCard } from "./ReviewCard.tsx";

const id = (n: number) => parsed(StudyItemId, `00000000-0000-4000-8000-00000000000${n}`);
const prompt = (answer: AnswerMode): ReviewPrompt => ({
  studyItemId: id(1),
  exampleId: "a",
  sentence: { before: "犬", target: "より", after: "猫が好きです。" },
  answer,
  cards: [{ studyItemId: id(2), pattern: "まで", meaning: "until" }, { studyItemId: id(1), pattern: "より", meaning: "than" }],
  translationEn: null,
  japaneseExplanation: null,
  hint: null,
  facets: [{ facet: "cloze", answerData: { facet: "japanese", accepted: [{ id: "a", written: "より", reading: null, message: null }], alternates: [], knownWrong: [] } }],
});

type Flight = { card: Element; frames: Keyframe[]; options: KeyframeAnimationOptions; onfinish?: () => void };
let flights: Flight[];
const motion = (reduced: boolean) => vi.stubGlobal("matchMedia", () => ({ matches: reduced }));

beforeEach(() => {
  flights = [];
  motion(false);
  Element.prototype.animate = vi.fn(function (this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    const flight: Flight = { card: this, frames, options };
    flights.push(flight);
    return flight as unknown as Animation;
  }) as unknown as Element["animate"];
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return this.classList.contains("gap") ? new DOMRect(400, 100, 20, 50) : new DOMRect(100, 300, 70, 100);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "animate");
});

const open = (answer: AnswerMode, passed = true, progress?: number) => {
  const onDone = vi.fn();
  render(<ReviewCard prompt={prompt(answer)} preferences={{ convertRomaji: false, explanations: "english" }} submit={async () => ({ passed, facets: [{ facet: "cloze", outcome: passed ? "pass" : "fail" }] })} onDone={onDone} progress={progress} />);
  return onDone;
};
const card = (name: string) => screen.queryByRole("button", { name });
const take = async (name: string) => {
  fireEvent.click(card(name)!);
  await screen.findByRole("status");
};
const typeIt = async () => {
  fireEvent.change(screen.getByLabelText("Answer"), { target: { value: "より" } });
  fireEvent.click(screen.getByRole("button", { name: "Check" }));
  await screen.findByRole("status");
};

describe("a right card", () => {
  it("lifts, then flies into the gap and shrinks to its size", () => {
    expect(path(new DOMRect(100, 300, 70, 100), new DOMRect(400, 100, 20, 50))).toEqual([
      { transform: "none", opacity: 1 },
      { offset: 0.36, transform: "translate(27.5px, -53.25px) scale(1.1)", opacity: 1 },
      { transform: "translate(275px, -225px) scale(0.5)", opacity: 0.1 },
    ]);
  });

  it("leaves the gap open until it lands, then fills it and leaves its place empty", async () => {
    open("tap");
    await take("より");
    expect(flights).toHaveLength(1);
    expect(flights[0]!.card.getAttribute("aria-label")).toBe("より");
    expect(flights[0]!.options).toMatchObject({ duration: 540, delay: 0 });
    expect(screen.getByLabelText("blank")).toBeTruthy();
    act(() => flights[0]!.onfinish!());
    expect(screen.queryByLabelText("blank")).toBeNull();
    expect(document.querySelector(".filled")!.textContent).toBe("より");
    expect(card("より")).toBeNull();
    expect(card("まで")).toBeTruthy();
  });

  it("turns over with the others before it flies when the answer was typed", async () => {
    open("type");
    expect(screen.getAllByRole("button", { name: "Face-down card" })).toHaveLength(2);
    expect(document.querySelectorAll("[data-down]")).toHaveLength(2);
    await typeIt();
    expect(screen.queryByRole("button", { name: "Face-down card" })).toBeNull();
    expect(document.querySelectorAll("[data-down]")).toHaveLength(0);
    expect(flights[0]!.options.delay).toBe(420);
  });

  it("goes in place under reduced motion", async () => {
    motion(true);
    open("tap");
    await take("より");
    expect(flights).toEqual([]);
    expect(document.querySelector(".filled")!.textContent).toBe("より");
    expect(card("より")).toBeNull();
  });
});

describe("a miss", () => {
  it("fills the gap at once, shakes the taken card and raises the right one, with no flight", async () => {
    open("tap", false);
    await take("まで");
    expect(flights).toEqual([]);
    expect(document.querySelector(".filled")!.getAttribute("data-verdict")).toBe("miss");
    expect(card("まで")!.hasAttribute("data-missed")).toBe(true);
    expect(card("まで")!.hasAttribute("data-raised")).toBe(false);
    expect(card("より")!.hasAttribute("data-raised")).toBe(true);
    expect(card("より")!.hasAttribute("data-missed")).toBe(false);
  });
});

describe("Show answer", () => {
  it("raises the right card and marks no other as missed", async () => {
    open("tap", false);
    await take("Show answer");
    expect(card("より")!.hasAttribute("data-raised")).toBe(true);
    expect(document.querySelectorAll("[data-missed]")).toHaveLength(0);
  });
});

describe("the line that shows how far the Learner is", () => {
  const line = () => document.querySelector<HTMLElement>(".review-progress i");

  it("is as long as the part done", () => {
    open("tap", true, 0.25);
    expect(line()!.style.getPropertyValue("scale")).toBe("0.25 1");
  });

  it("is absent where nothing counts it", () => {
    open("tap");
    expect(line()).toBeNull();
  });
});

describe("Next", () => {
  const leaving = () => document.querySelector(".review-play")!.hasAttribute("data-leaving");

  it("sweeps the cards away first, once, then goes on", async () => {
    const onDone = open("tap", false);
    await take("まで");
    expect(leaving()).toBe(false);
    fireEvent.click(card("Next")!);
    expect(leaving()).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
    expect((card("Next") as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
  });

  it("goes on at once under reduced motion", async () => {
    motion(true);
    const onDone = open("tap", false);
    await take("まで");
    fireEvent.click(card("Next")!);
    expect(onDone).toHaveBeenCalledOnce();
  });
});
