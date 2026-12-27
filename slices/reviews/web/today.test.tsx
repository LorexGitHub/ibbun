// why: @vitest-environment happy-dom renders React
import { cleanup, fireEvent, render as draw, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { HomeContext } from "@ibbun/ui";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StudyItemId } from "@ibbun/shared";
import type { AnswerMode, DueResponse, ReviewPrompt } from "../contract.ts";
import { parsed } from "../parse.ts";
import { widgets } from "./index.ts";
import { ReviewsScreen } from "./ReviewsScreen.tsx";

const render = (screen: ReactNode) => draw(screen, { wrapper: MemoryRouter });

afterEach(cleanup);

const YORI = parsed(StudyItemId, "00000000-0000-4000-8000-000000000001");
const prompt = (exampleId: string, answer: AnswerMode = "tap"): ReviewPrompt => ({
  studyItemId: YORI,
  exampleId,
  sentence: { before: "犬", target: "より", after: "猫が好きです。" },
  answer,
  cards: [{ studyItemId: YORI, pattern: "より", meaning: "than" }],
  translationEn: null,
  japaneseExplanation: null,
  hint: null,
  facets: [{ facet: "cloze", answerData: { facet: "japanese", accepted: [], alternates: [], knownWrong: [] } }],
});

const today = (reviews: ReviewPrompt[], load?: () => Promise<DueResponse>) => {
  const due: DueResponse = { preferences: { convertRomaji: false, explanations: "english" }, reviews };
  const none = async () => ({ ...due, reviews: [] });
  const begin = vi.fn();
  const waiting = vi.fn();
  const App = () => {
    const [resting, setResting] = useState(true);
    const start = (path: string) => {
      begin(path);
      setResting(false);
    };
    return (
      <HomeContext value={{ resting, beside: resting ? <p>next up</p> : null, begin: start, waiting }}>
        <ReviewsScreen load={load ?? (async () => due)} submit={async () => ({ passed: true, facets: [{ facet: "cloze", outcome: "pass" }] })} wrapUp={none} ghosts={none} />
      </HomeContext>
    );
  };
  render(<App />);
  return { begin, waiting };
};
const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

const ASK = "Take the card that fits.";

describe("what the Learner is asked to do", () => {
  it("is said once the session runs, not on Today", async () => {
    today([prompt("a"), prompt("b")]);
    await screen.findByRole("button", { name: "より" });
    expect(screen.queryByText(ASK)).toBeNull();
    await press("より");
    await press("Next");
    expect(await screen.findByText(ASK)).toBeTruthy();
    expect(document.querySelector(".review-beside")).toBeNull();
  });

  it("is in the field instead when the Learner types", async () => {
    today([prompt("a", "type")]);
    const field = await screen.findByPlaceholderText("Type it: you know this one");
    fireEvent.focus(field);
    expect(screen.queryByText(ASK)).toBeNull();
  });

  it("is to type the missing part when the Learner turned the cards down", async () => {
    today([prompt("a")]);
    await press("Cards down");
    expect(screen.getByPlaceholderText("Type the missing part")).toBeTruthy();
    expect(screen.queryByText(ASK)).toBeNull();
  });
});

describe("Reviews on Today", () => {
  it("is the home widget", () => expect(widgets).toEqual([{ slot: "home", component: ReviewsScreen }]));

  it("lays the first Review with what is next beside it, and says how many wait", async () => {
    const { begin, waiting } = today([prompt("a"), prompt("b")]);
    await screen.findByRole("button", { name: "より" });
    expect(screen.getByText("next up")).toBeTruthy();
    await waitFor(() => expect(waiting).toHaveBeenCalledWith({ "/": 2 }));
    expect(screen.queryByText("2")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Reviews" })).toBeNull();
    expect(begin).not.toHaveBeenCalled();
  });

  it("becomes the session when a card is taken: the count shows and what is next steps away", async () => {
    const { begin } = today([prompt("a"), prompt("b")]);
    await press("より");
    expect((await screen.findByRole("status")).textContent).toContain("Right.");
    expect(begin).toHaveBeenCalledWith("/reviews");
    expect(screen.queryByText("next up")).toBeNull();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Reviews" })).toBeTruthy();
  });

  it("does not take the cursor on a typed Review, and begins once the Learner goes to the field", async () => {
    const { begin } = today([prompt("a", "type")]);
    const field = await screen.findByLabelText("Answer");
    expect(document.activeElement).not.toBe(field);
    expect(begin).not.toHaveBeenCalled();
    fireEvent.focus(field);
    expect(begin).toHaveBeenCalledWith("/reviews");
  });

  it("begins when the cards are turned down, with the cursor in the field", async () => {
    const { begin } = today([prompt("a")]);
    await press("Cards down");
    expect(begin).toHaveBeenCalledWith("/reviews");
    expect(document.activeElement).toBe(screen.getByLabelText("Answer"));
  });

  it("puts what is next in the panel when nothing is due", async () => {
    const { begin, waiting } = today([]);
    await screen.findByRole("heading", { name: "Nothing is due" });
    expect(screen.getByText("Learn a batch and its Reviews will come due here.")).toBeTruthy();
    expect(screen.getByText("next up")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Where next" })).toBeNull();
    await waitFor(() => expect(waiting).toHaveBeenCalledWith({ "/": 0 }));
    expect(begin).not.toHaveBeenCalled();
  });

  it("shows the usual ending after a session begun here", async () => {
    today([prompt("a")]);
    await press("より");
    await press("Next");
    await screen.findByRole("heading", { name: "Reviews done" });
    expect(screen.getByText("1 of 1 right first time.")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Where next" })).toBeTruthy();
  });

  it("still offers what is next when the Reviews don't load", async () => {
    today([], async () => Promise.reject(new Error("offline")));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("next up")).toBeTruthy();
  });
});
