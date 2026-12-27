// why: @vitest-environment happy-dom renders React
import { cleanup, fireEvent, render as draw, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StudyItemId } from "@ibbun/shared";
import type { AnswerMode, DueResponse, ReviewPrompt, SubmitRequest, SubmitResponse } from "../contract.ts";
import { parsed } from "../parse.ts";
import { ReviewsScreen } from "./ReviewsScreen.tsx";

const render = (screen: ReactNode) => draw(screen, { wrapper: MemoryRouter });

afterEach(cleanup);

const id = (n: number) => parsed(StudyItemId, `00000000-0000-4000-8000-00000000000${n}`);
const YORI = { studyItemId: id(1), pattern: "より", meaning: "than" };
const MADE = { studyItemId: id(2), pattern: "まで", meaning: "until" };
const TAI = { studyItemId: id(3), pattern: "たい", meaning: "want to" };

const prompt = (exampleId: string, answer: AnswerMode = "tap"): ReviewPrompt => ({
  studyItemId: YORI.studyItemId,
  exampleId,
  sentence: { before: "犬", target: "より", after: "猫が好きです。" },
  answer,
  cards: [MADE, YORI, TAI],
  translationEn: "I like cats more than dogs.",
  japaneseExplanation: null,
  hint: null,
  facets: [{ facet: "cloze", answerData: { facet: "japanese", accepted: [{ id: "a", written: "より", reading: null, message: null }], alternates: [], knownWrong: [] } }],
});
const due = (...reviews: ReviewPrompt[]): DueResponse => ({ preferences: { convertRomaji: false, explanations: "english" }, reviews });
const graded = async ({ taken, revealed, facets }: SubmitRequest): Promise<SubmitResponse> => {
  const passed = !revealed && (taken ? taken === YORI.studyItemId : facets[0]!.input === "より");
  return { passed, facets: [{ facet: "cloze", outcome: passed ? "pass" : "fail" }] };
};

const start = (reviews: ReviewPrompt[], { wrapUp = async () => due(), ghosts = async () => due() } = {}) => {
  const submit = vi.fn(graded);
  render(<ReviewsScreen load={async () => due(...reviews)} submit={submit} wrapUp={wrapUp} ghosts={ghosts} />);
  return submit;
};
const card = (pattern: string) => screen.findByRole<HTMLButtonElement>("button", { name: pattern });
const take = async (pattern: string) => {
  await waitFor(async () => expect((await card(pattern)).disabled).toBe(false));
  fireEvent.click(await card(pattern));
};
const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));
const laid = () => screen.queryAllByRole("button").map((b) => b.getAttribute("aria-label")).filter((name) => name && name !== "Face-down card");
const status = async () => (await screen.findByRole("status")).textContent;

describe("a Review answered by tapping", () => {
  it("lays the cards face up, with no field and no Check", async () => {
    start([prompt("a")]);
    await card("より");
    expect(laid()).toEqual(["まで", "より", "たい"]);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Check" })).toBeNull();
  });

  it("sends the taken card, takes it off the mat when right, and fills the gap", async () => {
    const submit = start([prompt("a")]);
    await take("より");
    expect(await status()).toBe("Right.より than");
    expect(submit).toHaveBeenCalledOnce();
    expect(submit.mock.calls[0]![0]).toMatchObject({ kind: "srs", taken: YORI.studyItemId, revealed: false, facets: [{ facet: "cloze", input: "", attempts: [] }] });
    expect(laid()).toEqual(["まで", "たい"]);
        expect(document.querySelector(".filled")!.textContent).toBe("より");
  });

  it("raises the right card after a miss and gives the meaning of both", async () => {
    start([prompt("a")]);
    await take("まで");
    expect(await status()).toBe("It was より.まで untilより than");
    expect((await card("より")).hasAttribute("data-raised")).toBe(true);
    expect((await card("まで")).hasAttribute("data-raised")).toBe(false);
  });

  it("takes one card only: the others can't be taken after it, nor while it is sent", async () => {
    const submit = start([prompt("a")]);
    await take("まで");
    fireEvent.click(await card("より"));
    await status();
    expect((await card("たい")).disabled).toBe(true);
    expect(submit).toHaveBeenCalledOnce();
  });

  it("raises the right card for Show answer, and records it as revealed", async () => {
    const submit = start([prompt("a")]);
    await press("Show answer");
    expect(await status()).toBe("It was より.より than");
    expect(submit.mock.calls[0]![0]).toMatchObject({ revealed: true });
    expect(submit.mock.calls[0]![0]).not.toHaveProperty("taken");
    expect((await card("より")).hasAttribute("data-raised")).toBe(true);
  });

  it("says so when the answer was not saved, and lets the Learner take a card again", async () => {
    const submit = vi.fn(graded).mockRejectedValueOnce(new Error("offline"));
    render(<ReviewsScreen load={async () => due(prompt("a"))} submit={submit} ghosts={async () => due()} />);
    await take("より");
    expect((await screen.findByRole("alert")).textContent).toBe("Your answer was not saved. Try again.");
    await take("より");
    expect(await status()).toContain("Right.");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("what the screen leaves out", () => {
  const empty = (selector: string) => [...document.querySelectorAll(selector)].filter((e) => e.textContent === "");

  it("has no empty strip under the Sentence when nothing is shown there", async () => {
    start([{ ...prompt("a"), translationEn: null }]);
    await card("より");
    expect(document.querySelector(".reading-en")).toBeNull();
  });

  it("has no empty line in the result when the grade carries no message", async () => {
    start([prompt("a")]);
    await take("より");
    await status();
    expect(empty("[role=status] p")).toEqual([]);
  });
});

describe("cards face down", () => {
  it("put the field right under the Sentence until the answer is graded, and never on a tapped Review", async () => {
    const typing = () => document.querySelector(".mat-screen")!.hasAttribute("data-field");
    start([prompt("a", "type"), prompt("b")]);
    const field = await screen.findByLabelText("Answer");
    expect(typing()).toBe(true);
    expect(field.getAttribute("spellcheck")).toBe("false");
    fireEvent.change(field, { target: { value: "より" } });
    await press("Check");
    await status();
    expect(typing()).toBe(false);
    await press("Next");
    await card("より");
    expect(typing()).toBe(false);
  });

  it("are the only way for a Young or Mature Grammar Point, and turn over once it is answered", async () => {
    start([prompt("a", "type")]);
    const field = await screen.findByLabelText("Answer");
    expect(laid()).toEqual([]);
    expect(screen.queryByRole("button", { name: /^Cards/ })).toBeNull();
    fireEvent.change(field, { target: { value: "より" } });
    await press("Check");
    expect(await status()).toContain("Right.");
    expect(laid()).toEqual(["まで", "たい"]);
  });

  it("can be chosen for any other, stay so for the next Review, and be turned up again", async () => {
    const submit = start([prompt("a"), prompt("b")]);
    await press("Cards down");
    expect(laid()).toEqual([]);
    fireEvent.change(await screen.findByLabelText("Answer"), { target: { value: "より" } });
    await press("Check");
    await status();
    expect(submit.mock.calls[0]![0]).not.toHaveProperty("taken");
    await press("Next");
    await screen.findByText("1");
    expect(screen.getByLabelText("Answer")).toBeTruthy();
    await press("Cards up");
    expect(laid()).toEqual(["まで", "より", "たい"]);
  });
});

describe("the mat after the due Reviews", () => {
  it("keeps typing in Wrap-Up for a point that was typed, though the server now says tap", async () => {
    start([prompt("a", "type")], { wrapUp: async () => due(prompt("again", "tap")) });
    fireEvent.change(await screen.findByLabelText("Answer"), { target: { value: "まで" } });
    await press("Check");
    await press("Next");
    await screen.findByRole("heading", { name: "Wrap-Up" });
    await screen.findByLabelText("Answer");
    expect(laid()).toEqual([]);
  });

  it("says how many are left in Wrap-Up: a miss keeps the number, a right answer lowers it", async () => {
    let n = 0;
    start([prompt("a"), prompt("b")], { wrapUp: async () => due(prompt(`again-${n++}`)) });
    for (let i = 0; i < 2; i++) {
      await take("まで");
      await press("Next");
    }
    expect(await screen.findByText(/^2 left/)).toBeTruthy();
    await take("まで");
    await press("Next");
    await waitFor(() => expect(screen.getByText(/^2 left/)).toBeTruthy());
    await take("より");
    await press("Next");
    expect(await screen.findByText(/^1 left/)).toBeTruthy();
  });

  it("lets a Ghost be tapped", async () => {
    const submit = start([], { ghosts: async () => due(prompt("ghost")) });
    await screen.findByRole("heading", { name: "Ghosts" });
    await take("より");
    await status();
    expect(submit.mock.calls[0]![0]).toMatchObject({ kind: "ghost", taken: YORI.studyItemId });
  });
});
