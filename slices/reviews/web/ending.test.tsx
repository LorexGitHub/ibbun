// why: @vitest-environment happy-dom renders React
import { cleanup, fireEvent, render as draw, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { StudyItemId } from "@ibbun/shared";
import type { DueResponse, ReviewPrompt, SubmitResponse } from "../contract.ts";
import { clearUntil, cramHref, fanned } from "./ending.ts";
import { ReviewsScreen } from "./ReviewsScreen.tsx";
import { parsed } from "../parse.ts";

const render = (screen: ReactNode) => draw(screen, { wrapper: MemoryRouter });

afterEach(cleanup);

const ID_A = parsed(StudyItemId, "00000000-0000-4000-8000-000000000001");
const ID_B = parsed(StudyItemId, "00000000-0000-4000-8000-000000000002");

describe("the line of fact when nothing is due", () => {
  const now = new Date(2026, 10, 12, 9, 5);

  it("gives the time of the next Review when it is today", () => {
    expect(clearUntil(new Date(2026, 10, 12, 16, 40).toISOString(), now)).toBe("Clear until 16:40");
    expect(clearUntil(new Date(2026, 10, 12, 9, 6).toISOString(), now)).toBe("Clear until 09:06");
  });

  it("adds the day when the next Review is on another day", () => {
    expect(clearUntil(new Date(2026, 10, 13, 7, 0).toISOString(), now)).toBe("Clear until Nov 13, 07:00");
  });

  it("says nothing when no Review is scheduled", () => {
    expect(clearUntil(null, now)).toBeNull();
    expect(clearUntil(undefined, now)).toBeNull();
  });
});

describe("the cards of a session", () => {
  const outcome = (n: number, passed: boolean) => ({ studyItemId: parsed(StudyItemId, `00000000-0000-4000-8000-0000000000${10 + n}`), pattern: String(n), passed });

  it("fans at most five, the missed ones first", () => {
    const session = Array.from({ length: 12 }, (_, n) => outcome(n, n !== 11));
    expect(fanned(session).map((o) => o.pattern)).toEqual(["11", "0", "1", "2", "3"]);
  });

  it("go to Cram only when some were missed", () => {
    expect(cramHref([outcome(1, true)])).toBeNull();
    expect(cramHref([outcome(1, false), outcome(2, true), outcome(3, false)])).toBe("/cram?items=00000000-0000-4000-8000-000000000011,00000000-0000-4000-8000-000000000013");
  });
});

describe("the end of the reviews screen", () => {
  const prompt = (studyItemId: StudyItemId, exampleId: string): ReviewPrompt => ({
    studyItemId,
    exampleId,
    sentence: { before: "", target: "水", after: "。" },
    answer: "type",
    cards: [{ studyItemId: studyItemId, pattern: "を", meaning: "marks the object" }],
    translationEn: null,
    japaneseExplanation: null,
    hint: null,
    facets: [{ facet: "cloze", answerData: { facet: "japanese", accepted: [{ id: "a", written: "水", reading: null, message: null }], alternates: [], knownWrong: [] } }],
  });
  const preferences = { convertRomaji: false, explanations: "english" as const };
  const due = (reviews: ReviewPrompt[], nextDue?: string | null): DueResponse => ({ preferences, reviews, nextDue });
  const verdict = (passed: boolean): SubmitResponse => ({ passed, facets: [{ facet: "cloze", outcome: passed ? "pass" : "fail" }] });
  const none = async () => due([]);
  const doors = () => [...screen.getByRole("navigation", { name: "Where next" }).querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]);
  const answer = async (text: string) => {
    fireEvent.change(await screen.findByLabelText("Answer"), { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    fireEvent.click(await screen.findByRole("button", { name: "Next" }));
  };

  it("says until when it is clear and offers Learn, never Come back later", async () => {
    const later = new Date(Date.now() + 60_000);
    render(<ReviewsScreen load={async () => due([], later.toISOString())} ghosts={none} />);
    expect(await screen.findByRole("heading", { name: "Nothing is due" })).toBeTruthy();
    expect(screen.getByText(clearUntil(later.toISOString(), new Date())!)).toBeTruthy();
    expect(doors()).toEqual([["Learn new cards", "/learn"]]);
    expect(screen.queryByText(/come back later/i)).toBeNull();
    expect(screen.queryByText(/right first time/)).toBeNull();
  });

  it("says the day's Reviews are done when the Learner's own limit holds the rest back", async () => {
    render(<ReviewsScreen load={async () => ({ ...due([]), limitReached: true })} ghosts={none} />);
    expect(await screen.findByRole("heading", { name: "Today's Reviews are done" })).toBeTruthy();
    expect(screen.getByText(/The rest come back tomorrow/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/settings");
    expect(screen.queryByText("Nothing is due")).toBeNull();
  });

  it("shows no time when no Review is scheduled", async () => {
    render(<ReviewsScreen load={none} ghosts={none} />);
    await screen.findByRole("heading", { name: "Nothing is due" });
    expect(screen.queryByText(/Clear until/)).toBeNull();
  });

  it("counts the session and opens Cram on the Lapses after a miss", async () => {
    const answers = [true, false];
    render(
      <ReviewsScreen
        load={async () => due([prompt(ID_A, "a"), prompt(ID_B, "b")])}
        submit={async () => verdict(answers.shift()!)}
        wrapUp={none}
        ghosts={none}
       
      />,
    );
    await answer("水");
    await waitFor(() => expect(document.querySelector(".review-count")!.textContent).toBe("1 due"));
    await answer("ちがう");
    expect(await screen.findByRole("heading", { name: "Reviews done" })).toBeTruthy();
    expect(screen.getByText("1 of 2 right first time.")).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(doors()).toEqual([
      ["Read a story", "/reading"],
      ["Cram the Lapses", `/cram?items=${ID_B}`],
      ["Back to Today", "/"],
    ]);
  });

  it("offers no Cram after a session with no miss", async () => {
    render(<ReviewsScreen load={async () => due([prompt(ID_A, "a")])} submit={async () => verdict(true)} wrapUp={none} ghosts={none} />);
    await answer("水");
    await screen.findByText("1 of 1 right first time.");
    expect(doors().map(([, href]) => href)).toEqual(["/reading", "/"]);
  });
});
