// why: @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StudyItemId } from "@ibbun/shared";
import type { Batch, CompleteRequest, QuizAnswer, QuizPrompt, State, StoryStart, TextView } from "../contract.ts";
import { HomeContext, WayOutContext } from "@ibbun/ui";
import { parsed } from "../server/parsed.ts";
import { learnApi, type LearnApi } from "./learn-client.ts";
import { notAnswers, shownByDefault, SWITCH_TO_JAPANESE } from "./check.ts";
import { faceOf, isOver, tallyOf } from "./batch-view.ts";
import { LearnScreen } from "./LearnScreen.tsx";
import { TallyScreen } from "./TallyScreen.tsx";
import { ReadingStep } from "./ReadingStep.tsx";
import { answered, isFinished, startQuiz, type Given, type Reply } from "./queue.ts";

afterEach(cleanup);

const answer = (id: string, written: string, extra: object = {}) => ({ id, written, reading: null, message: null, ...extra });
const idOf = (n: number) => parsed(StudyItemId, `00000000-0000-4000-8000-00000000000${n}`);
const TEXT_ID = "00000000-0000-4000-8000-0000000000f1";

const card = (n: number, pattern: string, meaning = "") => ({ studyItemId: idOf(n), pattern, meaning });
const cards = [card(5, "たい", "want to"), card(1, "がいる", "there is (a living thing)"), card(2, "を", "marks the object")];

const gaIru: QuizPrompt = {
  studyItemId: idOf(1),
  exampleId: "ex-1",
  sentence: { before: "ねこ", target: "が", after: "いる。" },
  translationEn: "There is a cat.",
  japaneseExplanation: "生き物がそこにいる。",
  facets: [
    {
      facet: "cloze",
      answerData: {
        facet: "japanese",
        accepted: [answer("a1", "が")],
        alternates: [answer("alt", "がー", { message: "that works, but we want the plain form" })],
        knownWrong: [],
      },
    },
  ],
  cards,
};

const woNomu: QuizPrompt = {
  ...gaIru,
  studyItemId: idOf(2),
  exampleId: "ex-2",
  sentence: { before: "水", target: "を", after: "飲む。" },
  translationEn: "I drink water.",
  facets: [{ facet: "cloze", answerData: { facet: "japanese", accepted: [answer("a2", "を")], alternates: [], knownWrong: [] } }],
};

const lessonOf = (prompt: QuizPrompt, pattern: string, extra: object = {}) => ({
  studyItemId: prompt.studyItemId,
  title: `〜${pattern}`,
  pattern,
  meaning: "there is (a living thing)",
  formation: ["N + がいる"],
  casualForms: [],
  notes: null,
  japaneseExplanation: null,
  examples: [{ ...prompt.sentence, translationEn: prompt.translationEn }],
  ...extra,
});

const batchOf = (items: Batch["items"], over: Partial<Batch> = {}): Batch => ({
  preferences: { convertRomaji: true, explanations: "english" },
  items,
  ...over,
});

const state = (over: Partial<State> = {}): State => ({ activeLevels: ["N5"], batchSize: 5, nextText: { done: 1, every: 3 }, stories: "on", doneForToday: false, ...over });

const gaItem = { lesson: lessonOf(gaIru, "がいる", { casualForms: ["がいるよ"], notes: "for living things", japaneseExplanation: "生き物がいる。" }), prompt: gaIru };
const woItem = { lesson: lessonOf(woNomu, "を", { meaning: "marks the object", formation: ["N + を + V"] }), prompt: woNomu };
const twoItems = batchOf([gaItem, woItem]);
const niItem = (() => {
  const prompt: QuizPrompt = { ...woNomu, studyItemId: idOf(4), exampleId: "ex-4" };
  return { lesson: lessonOf(prompt, "に"), prompt };
})();

const story: TextView = {
  title: "朝ごはん",
  sentences: [
    {
      id: "00000000-0000-4000-8000-0000000000a1",
      runs: [
        { text: "水", reading: "みず", wordId: idOf(1), highlight: "batch", card: null },
        { text: "茶", reading: null, wordId: idOf(3), highlight: "earlier", card: null },
        { text: "が", reading: null, wordId: idOf(6), highlight: null, card: idOf(1) },
        { text: "いる", reading: null, wordId: null, highlight: null, card: idOf(1) },
        { text: "。", reading: null, wordId: null, highlight: null, card: null },
      ],
      translation: "Water and tea.",
    },
  ],
};

const storyCard = (n: number, pattern: string) => ({ studyItemId: idOf(n), pattern, meaning: `means ${pattern}`, formation: [`N + ${pattern}`, pattern] });
const completes = (story: StoryStart) => vi.fn(async (request: CompleteRequest) => ({ recorded: request.answers.length, story }));
const writing: StoryStart = { status: "writing", cards: [storyCard(2, "を"), storyCard(3, "ほうが")] };

const apiOf = (over: Partial<LearnApi> = {}): LearnApi => ({
  state: vi.fn(async () => state()),
  batch: vi.fn(async () => twoItems),
  start: vi.fn(async () => undefined),
  now: vi.fn(async () => twoItems),
  saveLevels: vi.fn(async () => state()),
  skip: vi.fn(async () => undefined),
  complete: completes({ status: "counting" }),
  text: vi.fn(async () => ({ status: "writing" as const })),
  markRead: vi.fn(async () => undefined),
  lookUp: vi.fn(async () => ({ label: "水", reading: "みず", meanings: ["water"] })),
  ...over,
});

const withText = (over: Partial<LearnApi> = {}) =>
  apiOf({ complete: completes(writing), text: vi.fn(async () => ({ status: "ready" as const, textId: TEXT_ID, text: story })), ...over });

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const open = async (api = apiOf()) => {
  render(<LearnScreen api={api} />);
  await screen.findByRole("heading", { name: /new card/ });
  return api;
};
const checked = (name: string) => (screen.getByRole("radio", { name }) as HTMLInputElement).checked;

describe("Learn opened for one level", () => {
  afterEach(() => history.replaceState(null, "", "/"));

  it("asks for that level's batch, and for the active levels' batch without one", async () => {
    history.replaceState(null, "", "/learn?level=n3");
    expect((await open()).batch).toHaveBeenCalledWith("N3");
    cleanup();
    history.replaceState(null, "", "/learn");
    expect((await open()).batch).toHaveBeenCalledWith(undefined);
  });

  it("shows that level in the chooser, not the active level", async () => {
    history.replaceState(null, "", "/learn?level=n3");
    await open();
    expect(checked("N3")).toBe(true);
    expect(checked("N5")).toBe(false);
  });
});

const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const onCard = (at: number, of: number) => waitFor(() => expect(heading()).toBe(`New card ${at} of ${of}`));
const toTake = (n: number) => waitFor(() => expect(heading()).toBe(`${n} to take`));
const lessons = async () => {
  press("Start");
  await onCard(1, 2);
};
const bothLessons = () => {
  press("Turn it over");
  press("Next card");
  press("Turn it over");
  press(/^Take the/);
};
const take = (pattern: string) => {
  press(pattern);
  const verdict = screen.getByRole("status").textContent;
  press("Next");
  return verdict;
};
const passQuiz = async () => {
  expect(take("がいる")).toContain("Right.");
  expect(take("を")).toContain("Right.");
};
const learned = (n: number) => screen.findByRole("heading", { name: `${n} learned` });

describe("the quiz queue", () => {
  const given = (passed: boolean, input = "x"): Given[] => [{ facet: "cloze", input, passed, attempts: [] }];
  const reply = (passed: boolean, input = "x", over: Partial<Reply> = {}): Reply => ({ given: given(passed, input), timeToAnswerMs: 5, ...over });

  it("keeps a correct answer and finishes when nothing is left", () => {
    const quiz = answered(startQuiz([gaIru]), reply(true, "が", { timeToAnswerMs: 1200 }));
    expect(isFinished(quiz)).toBe(true);
    expect(quiz.answers).toEqual([{ studyItemId: gaIru.studyItemId, exampleId: "ex-1", facets: [{ facet: "cloze", input: "が", attempts: [] }], timeToAnswerMs: 1200 }]);
  });

  it("sends a miss to the back and keeps the wrong tries for the final answer", () => {
    let quiz = answered(startQuiz([gaIru, woNomu]), reply(false, "ちがう"));
    expect(quiz.queue.map((p) => p.exampleId)).toEqual(["ex-2", "ex-1"]);
    expect(quiz.answers).toEqual([]);
    quiz = answered(quiz, reply(true, "を"));
    quiz = answered(quiz, { given: [{ facet: "cloze", input: "が", passed: true, attempts: ["がー"] }], timeToAnswerMs: 7 });
    expect(isFinished(quiz)).toBe(true);
    expect(quiz.answers[1]!.facets).toEqual([{ facet: "cloze", input: "が", attempts: ["ちがう", "がー"] }]);
  });

  it("keeps the card that was taken as the answer", () => {
    expect(answered(startQuiz([gaIru]), reply(true, "", { taken: idOf(1) })).answers[0]).toMatchObject({ taken: idOf(1), facets: [{ input: "" }] });
  });

  it("counts every answer it takes, right or missed", () => {
    expect(startQuiz([gaIru]).asked).toBe(0);
    let quiz = answered(startQuiz([gaIru]), reply(false));
    quiz = answered(quiz, reply(true));
    expect(quiz.asked).toBe(2);
  });

  it("ignores an answer when no question is left", () => {
    const quiz = startQuiz([]);
    expect(answered(quiz, reply(true))).toBe(quiz);
  });
});

describe("a batch as the screens show it", () => {
  it("shows a Grammar Point by its pattern, nothing that gives it away", () => {
    expect(faceOf(gaItem)).toEqual({ id: idOf(1), pattern: "がいる" });
  });

  it("is over when no lesson is left and nothing waits for the quiz", () => {
    expect(isOver([gaItem, woItem], 1, [])).toBe(false);
    expect(isOver([gaItem, woItem], 2, [])).toBe(false);
    expect(isOver([gaItem, woItem], 2, [idOf(1)])).toBe(false);
    expect(isOver([gaItem, woItem], 1, [idOf(1), idOf(2)])).toBe(false);
    expect(isOver([gaItem, woItem], 2, [idOf(1), idOf(2)])).toBe(true);
  });

  it("tallies the batch with a mark on what the Learner marked as Known", () => {
    expect(tallyOf([gaItem, woItem], [idOf(2)], 1)).toEqual({
      learned: 1,
      items: [
        { id: idOf(1), pattern: "がいる", known: false },
        { id: idOf(2), pattern: "を", known: true },
      ],
    });
  });
});

describe("the Learn screen", () => {
  it("shows the level Learn draws from, no type to choose, and the new cards face down", async () => {
    await open();
    expect(checked("N5")).toBe(true);
    expect(checked("N4")).toBe(false);
    expect(screen.getByRole("radio", { name: "Unlevelled" })).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(document.querySelectorAll(".learn-fan .grab-back")).toHaveLength(2);
    expect(screen.queryByText("がいる")).toBeNull();
    expect(screen.queryByText("there is (a living thing)")).toBeNull();
    expect(screen.queryByText(/today|budget/i)).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("2 new cards");
  });

  it("draws from N5 when the Learner has no active level saved", async () => {
    await open(apiOf({ state: vi.fn(async () => state({ activeLevels: [] })) }));
    expect(checked("N5")).toBe(true);
  });

  it("changes the level in one choice, saves it and loads the batch again", async () => {
    let saved = state();
    const api = await open(apiOf({ state: vi.fn(async () => saved), saveLevels: vi.fn(async (activeLevels) => (saved = state({ activeLevels }))) }));
    fireEvent.click(screen.getByRole("radio", { name: "N4" }));
    await waitFor(() => expect(api.saveLevels).toHaveBeenLastCalledWith(["N4"]));
    await waitFor(() => expect(api.batch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(checked("N4")).toBe(true));
    fireEvent.click(screen.getByRole("radio", { name: "Unlevelled" }));
    await waitFor(() => expect(api.saveLevels).toHaveBeenLastCalledWith(["unlevelled"]));
  });

  const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
  const startButton = () => screen.getByRole("button", { name: "Start" }) as HTMLButtonElement;

  it("marks the chosen level at once, and holds Start until its batch is there", async () => {
    let arrive = (_: Batch) => {};
    const later = new Promise<Batch>((resolve) => (arrive = resolve));
    await open(apiOf({ batch: vi.fn(async (level) => (level === "N4" ? later : twoItems)) }));
    pick("N4");
    expect(checked("N4")).toBe(true);
    expect(checked("N5")).toBe(false);
    expect(startButton().disabled).toBe(true);
    arrive(batchOf([gaItem]));
    await screen.findByRole("heading", { name: "1 new card" });
    expect(startButton().disabled).toBe(false);
  });

  it("asks for the level's batch without waiting for the save, and reads the state only once", async () => {
    const api = await open(apiOf({ saveLevels: vi.fn(() => new Promise<State>(() => {})) }));
    pick("N4");
    expect(api.batch).toHaveBeenLastCalledWith("N4");
    expect(api.state).toHaveBeenCalledTimes(1);
  });

  it("keeps the last level chosen when an earlier one answers late", async () => {
    let arrive = (_: Batch) => {};
    const late = new Promise<Batch>((resolve) => (arrive = resolve));
    await open(apiOf({ batch: vi.fn(async (level) => (level === "N4" ? late : level === "N3" ? batchOf([gaItem]) : twoItems)) }));
    pick("N4");
    pick("N3");
    await screen.findByRole("heading", { name: "1 new card" });
    await act(async () => arrive(batchOf([])));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("1 new card");
    expect(checked("N3")).toBe(true);
  });

  it("loads the Unlevelled batch once that choice is saved, and starts from it", async () => {
    history.replaceState(null, "", "/learn?level=n3");
    const steps: string[] = [];
    const api = await open(
      apiOf({
        saveLevels: vi.fn(async ([level]) => (steps.push(`save ${level}`), state({ activeLevels: ["unlevelled"] }))),
        batch: vi.fn(async (level) => (steps.push(`batch ${level}`), twoItems)),
      }),
    );
    pick("Unlevelled");
    await waitFor(() => expect(startButton().disabled).toBe(false));
    expect(steps).toEqual(["batch N3", "save unlevelled", "batch undefined"]);
    press("Start");
    expect(api.start).toHaveBeenCalledWith(undefined);
    history.replaceState(null, "", "/");
  });

  it("goes back to the saved level after a save that failed", async () => {
    await open(apiOf({ saveLevels: vi.fn(async () => Promise.reject(new Error("not saved"))) }));
    pick("N4");
    fireEvent.click(within(await screen.findByRole("alert")).getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: "2 new cards" });
    expect(checked("N5")).toBe(true);
  });

  it("takes the number off Learn in the rail once the day's new cards are done", async () => {
    const waiting = vi.fn();
    const shown = (doneForToday: boolean) => (
      <HomeContext value={{ resting: false, beside: null, begin: () => undefined, waiting }}>
        <LearnScreen key={String(doneForToday)} api={apiOf({ state: vi.fn(async () => state({ doneForToday })) })} />
      </HomeContext>
    );
    const { rerender } = render(shown(false));
    await screen.findByRole("button", { name: "Start" });
    expect(waiting).not.toHaveBeenCalled();
    rerender(shown(true));
    await waitFor(() => expect(waiting).toHaveBeenCalledExactlyOnceWith({ "/learn": 0 }));
  });

  it("says the day's new cards are done, not that the level is empty", async () => {
    render(<LearnScreen api={apiOf({ state: vi.fn(async () => state({ doneForToday: true })), batch: vi.fn(async () => batchOf([])) })} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Today's new cards are done" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/settings");
    expect(screen.getByRole("link", { name: "Start Reviews" })).toBeTruthy();
    expect(screen.queryByText(/Nothing new is left/)).toBeNull();
  });

  it("says nothing new is left for an empty batch, without sending the Learner away", async () => {
    await open(apiOf({ batch: vi.fn(async () => batchOf([])) }));
    expect(screen.getByText("Nothing new is left at this level. Choose another level, or keep what you learned fresh.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("No new cards here");
    expect(screen.getByRole("link", { name: "Start Reviews" }).getAttribute("href")).toBe("/reviews");
    expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
    expect(document.querySelector(".learn-fan")).toBeNull();
    expect(screen.queryByText(/come back|tomorrow/i)).toBeNull();
  });

  it("shows a failure instead of the screen", async () => {
    const state = vi.fn(async (): Promise<never> => Promise.reject(new Error("no session")));
    render(<LearnScreen api={apiOf({ state })} />);
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByRole("heading", { level: 1 }).textContent).toBe("Learn did not load");
    expect(within(alert).getByText("no session")).toBeTruthy();
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(state).toHaveBeenCalledTimes(2));
  });

  it("shows a failure to save the level", async () => {
    await open(apiOf({ saveLevels: vi.fn(async () => Promise.reject(new Error("not saved"))) }));
    fireEvent.click(screen.getByRole("radio", { name: "N4" }));
    expect(within(await screen.findByRole("alert")).getByText("not saved")).toBeTruthy();
  });
});

describe("the grammar lesson", () => {
  it("shows the card with its Sentence first, and what it means only once it is turned", async () => {
    await open();
    await lessons();
    expect(screen.getByRole("heading", { name: "がいる" })).toBeTruthy();
    expect(screen.getByRole("article").textContent).toBe("ねこがいる。");
    expect(screen.getByRole("article").querySelector("strong")!.textContent).toBe("が");
    expect(screen.queryByText("there is (a living thing)")).toBeNull();
    expect(screen.queryByText("There is a cat.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Mark as Known" })).toBeNull();
    press("Turn it over");
    expect(screen.getByRole("heading", { name: "がいる" })).toBeTruthy();
    expect(screen.getByText("there is (a living thing)")).toBeTruthy();
    expect(screen.getAllByRole("term").map((t) => [t.textContent, t.nextElementSibling!.textContent])).toEqual([["Formation", "N + がいる"], ["Casual form", "がいるよ"], ["Notes", "for living things"]]);
    expect(screen.getByText("生き物がいる。").lang).toBe("ja");
    expect(screen.getByText("There is a cat.").closest("article")).toBe(screen.getByRole("article"));
    expect(screen.getByRole("button", { name: "Mark as Known" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Turn it over" })).toBeNull();
    press("Next card");
    await onCard(2, 2);
    expect(screen.queryByText("marks the object")).toBeNull();
  });

  it("turns when the card itself is tapped, and back again", async () => {
    await open();
    await lessons();
    const front = screen.getByRole("button", { name: "がいる" });
    expect(front.getAttribute("aria-pressed")).toBe("false");
    press("がいる");
    expect(front.getAttribute("aria-pressed")).toBe("true");
    const back = screen.getByText("there is (a living thing)");
    expect(back.closest("[aria-hidden]")!.getAttribute("aria-hidden")).toBe("false");
    fireEvent.click(back);
    expect(back.closest("[aria-hidden]")!.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button", { name: "Turn it over" })).toBeTruthy();
    expect(screen.queryByText("There is a cat.")).toBeNull();
  });

  it("names how many cards wait on the mat after the last lesson, without those marked as Known", async () => {
    await open(apiOf({ batch: vi.fn(async () => batchOf([gaItem, woItem, niItem])) }));
    press("Start");
    press("Turn it over");
    press("Mark as Known");
    await onCard(2, 3);
    press("Turn it over");
    press("Next card");
    press("Turn it over");
    expect(screen.getByRole("button", { name: "Take the two cards" })).toBeTruthy();
    cleanup();
    await open(apiOf({ batch: vi.fn(async () => batchOf([gaItem])) }));
    press("Start");
    press("Turn it over");
    expect(screen.getByRole("button", { name: "Take the card" })).toBeTruthy();
    cleanup();
    const many = Array.from({ length: 11 }, (_, i) => ({ ...gaItem, lesson: { ...gaItem.lesson, studyItemId: parsed(StudyItemId, `00000000-0000-4000-8000-0000000001${10 + i}`) } }));
    await open(apiOf({ batch: vi.fn(async () => batchOf(many)) }));
    press("Start");
    for (let i = 0; i < 10; i += 1) (press("Turn it over"), press("Next card"));
    press("Turn it over");
    expect(screen.getByRole("button", { name: "Take the 11 cards" })).toBeTruthy();
  });

  it("shows every Example it was given, each with its own translation or none", async () => {
    const examples = [
      { before: "ねこ", target: "が", after: "いる。", translationEn: "There is a cat." },
      { before: "いぬ", target: "が", after: "いる。", translationEn: null },
    ];
    await open(apiOf({ batch: vi.fn(async () => batchOf([{ lesson: lessonOf(gaIru, "がいる", { examples }), prompt: gaIru }])) }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("1 new card");
    expect(document.querySelectorAll(".learn-fan .grab-back")).toHaveLength(1);
    press("Start");
    press("Turn it over");
    expect(screen.getAllByRole("article").map((a) => a.textContent)).toEqual(["ねこがいる。There is a cat.", "いぬがいる。"]);
  });

  it("leaves out the casual form and notes a Grammar Point does not have", async () => {
    await open();
    await lessons();
    press("Turn it over");
    press("Next card");
    press("Turn it over");
    expect(screen.getByText("Formation")).toBeTruthy();
    expect(screen.queryByText("Casual form")).toBeNull();
    expect(screen.queryByText("Notes")).toBeNull();
    expect(screen.queryByText(/Strokes|On'yomi|Part of speech/)).toBeNull();
  });

  it("counts up against the batch's fixed size, whatever is marked as Known", async () => {
    const api = await open(apiOf({ batch: vi.fn(async () => batchOf([gaItem, woItem, niItem])) }));
    press("Start");
    await onCard(1, 3);
    expect(screen.queryByText(/Lesson/)).toBeNull();
    press("Turn it over");
    press("Mark as Known");
    await waitFor(() => expect(api.skip).toHaveBeenCalledWith(gaIru.studyItemId, false));
    await onCard(2, 3);
    press("Turn it over");
    press("Next card");
    await onCard(3, 3);
  });

  it("leaves an item marked as Known out of the quiz", async () => {
    await open();
    await lessons();
    press("Turn it over");
    press("Mark as Known");
    await onCard(2, 2);
    press("Turn it over");
    press(/^Take the/);
    await toTake(1);
    expect(screen.getByRole("article").textContent).toContain("水");
  });

  it("ends on the Tally when every item was marked as Known, with no text to read", async () => {
    const api = await open(withText({ batch: vi.fn(async () => batchOf([gaItem])) }));
    press("Start");
    await act(async () => undefined);
    press("Turn it over");
    press("Mark as Known");
    await waitFor(() => expect(api.skip).toHaveBeenCalledOnce());
    await learned(0);
    expect(within(screen.getByRole("list", { name: "This batch" })).getByRole("listitem").textContent).toBe("がいるKnown");
    expect(screen.queryByRole("heading", { name: "Writing your story" })).toBeNull();
    expect(screen.getByText("You marked every card as Known.")).toBeTruthy();
    expect(api.complete).not.toHaveBeenCalled();
  });

  it("ends on the Tally when every item of a longer batch was marked as Known", async () => {
    const api = await open(apiOf());
    await lessons();
    press("Turn it over");
    press("Mark as Known");
    await onCard(2, 2);
    press("Turn it over");
    press("Mark as Known");
    await learned(0);
    expect(api.skip).toHaveBeenCalledTimes(2);
    expect(api.complete).not.toHaveBeenCalled();
  });

  it("sets readings over the kanji on the back, and only there", async () => {
    const lesson = lessonOf(gaIru, "必ずしも〜とは限らない", { formation: ["必ずしも", "Statement", "とは限らない"], casualForms: [], notes: "The 必ずしも～とは限らない grammar point" });
    await open(apiOf({ batch: vi.fn(async () => batchOf([{ lesson, prompt: gaIru }])) }));
    press("Start");
    await onCard(1, 1);
    press("Turn it over");
    expect(screen.getByText("Formation").nextElementSibling!.textContent).toBe("必(かなら)ずしも / Statement / とは限(かぎ)らない");
    expect(screen.getByText("Notes").nextElementSibling!.textContent).toBe("The 必(かなら)ずしも～とは限(かぎ)らない grammar point");
  });

  it("leaves out the formation a Grammar Point does not have", async () => {
    const bare = { lesson: lessonOf(gaIru, "がいる", { formation: [] }), prompt: gaIru };
    await open(apiOf({ batch: vi.fn(async () => batchOf([bare])) }));
    press("Start");
    await onCard(1, 1);
    press("Turn it over");
    expect(screen.getByText("there is (a living thing)")).toBeTruthy();
    expect(screen.queryByText("Formation")).toBeNull();
  });

  it("shows a failure to mark an item as Known", async () => {
    await open(apiOf({ skip: vi.fn(async () => Promise.reject(new Error("try again"))) }));
    await lessons();
    press("Turn it over");
    press("Mark as Known");
    expect((await screen.findByRole("alert")).textContent).toBe("try again");
    await onCard(1, 2);
  });
});

describe("starting a lesson", () => {
  it("tells the API, so the story can be written while the Learner studies", async () => {
    const api = await open();
    expect(api.start).not.toHaveBeenCalled();
    await lessons();
    expect(api.start).toHaveBeenCalledOnce();
  });

  it("goes on when that fails", async () => {
    await open(apiOf({ start: vi.fn(async () => Promise.reject(new Error("down"))) }));
    await lessons();
    await onCard(1, 2);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("the Tally", () => {
  const toTally = async (api = apiOf()) => {
    await open(api);
    await lessons();
    bothLessons();
    await passQuiz();
    await learned(2);
    return api;
  };

  it("shows the count, the batch with a mark per item, and the way home", async () => {
    await toTally();
    const rows = within(screen.getByRole("list", { name: "This batch" })).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual(["がいるLearned", "をLearned"]);
    expect(screen.getByRole("link", { name: "Back to Today" }).getAttribute("href")).toBe("/");
    expect(screen.queryByRole("button", { name: "Read the story" })).toBeNull();
  });

  it("keeps going with the next batch, as often as the Learner likes", async () => {
    const api = await toTally();
    await waitFor(() => expect(api.batch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect((screen.getByRole("button", { name: "Keep going" }) as HTMLButtonElement).disabled).toBe(false));
    press("Keep going");
    await onCard(1, 2);
    bothLessons();
    await passQuiz();
    await learned(2);
    await waitFor(() => expect(api.batch).toHaveBeenCalledTimes(3));
  });

  it("holds Keep going until the next batch is loaded", async () => {
    let release = (_: Batch) => undefined as void;
    const batch = vi.fn<LearnApi["batch"]>().mockResolvedValueOnce(twoItems).mockReturnValueOnce(new Promise((r) => (release = r)));
    await toTally(apiOf({ batch }));
    expect((screen.getByRole("button", { name: "Keep going" }) as HTMLButtonElement).disabled).toBe(true);
    release(batchOf([niItem]));
    await waitFor(() => expect((screen.getByRole("button", { name: "Keep going" }) as HTMLButtonElement).disabled).toBe(false));
    press("Keep going");
    await onCard(1, 1);
  });

  it("goes to the Learn screen when nothing new is left to keep going with", async () => {
    const batch = vi.fn<LearnApi["batch"]>().mockResolvedValueOnce(twoItems).mockResolvedValue(batchOf([]));
    await toTally(apiOf({ batch }));
    await waitFor(() => expect((screen.getByRole("button", { name: "Keep going" }) as HTMLButtonElement).disabled).toBe(false));
    press("Keep going");
    expect(await screen.findByText(/Nothing new is left/)).toBeTruthy();
  });
});

describe("Learn now", () => {
  it("opens the lessons of the asked-for item without the Learn screen, and tells the API the session is Learn now", async () => {
    const api = apiOf({ batch: vi.fn(async () => batchOf([])) });
    render(<LearnScreen api={api} nowId={idOf(2)} />);
    await onCard(1, 2);
    expect(api.now).toHaveBeenCalledWith(idOf(2));
    expect(screen.queryByRole("radio", { name: "N5" })).toBeNull();
    press("Turn it over");
    press("Mark as Known");
    await waitFor(() => expect(api.skip).toHaveBeenCalledWith(gaIru.studyItemId, true));
  });

  it("sends the quiz as Learn now and ends on the Tally when it has no Batch Text", async () => {
    const api = apiOf();
    render(<LearnScreen api={api} nowId={idOf(2)} />);
    await onCard(1, 2);
    bothLessons();
    await passQuiz();
    await waitFor(() => expect(api.complete).toHaveBeenCalledOnce());
    expect(vi.mocked(api.complete).mock.calls[0]![0].now).toBe(true);
    expect(await learned(2)).toBeTruthy();
  });

  it("has a Batch Text like any other batch: it opens after the quiz", async () => {
    const api = withText();
    render(<LearnScreen api={api} nowId={idOf(2)} />);
    await onCard(1, 2);
    bothLessons();
    await passQuiz();
    expect(await screen.findByRole("heading", { name: "朝ごはん" })).toBeTruthy();
    expect(api.text).toHaveBeenCalledWith([idOf(2), idOf(3)]);
  });

  it("shows a failure to load the item", async () => {
    const now = vi.fn(async (): Promise<never> => Promise.reject(new Error("no such Study Item")));
    render(<LearnScreen api={apiOf({ now })} nowId={idOf(2)} />);
    expect(within(await screen.findByRole("alert")).getByText("no such Study Item")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(now).toHaveBeenCalledTimes(2));
  });

  it("says so when the item has nothing to teach", async () => {
    render(<LearnScreen api={apiOf({ now: vi.fn(async () => batchOf([])) })} nowId={idOf(2)} />);
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("This item cannot be taught yet");
    expect(screen.getByRole("link", { name: "Learn something else" }).getAttribute("href")).toBe("/learn");
  });
});

describe("the quiz", () => {
  const toQuiz = async (api = apiOf()) => {
    await open(api);
    await lessons();
    bothLessons();
    return api;
  };
  const toTyping = async (api = apiOf()) => {
    await toQuiz(api);
    press("Cards down");
    return api;
  };
  const answerGa = (value = "が") => {
    type("Answer", value);
    press("Check");
  };
  const answersOf = (api: LearnApi): QuizAnswer[] => vi.mocked(api.complete).mock.calls[0]![0].answers;

  it("asks a miss again until the right card is taken, then records the quiz with the cards that were tried", async () => {
    const api = await toQuiz();
    const verdict = take("たい");
    expect(verdict).toBe("It was がいる.たい want toがいる there is (a living thing)");
    await toTake(2);
    expect(take("を")).toBe("Right.を marks the object");
    await toTake(1);
    take("がいる");
    await waitFor(() => expect(api.complete).toHaveBeenCalledOnce());
    const answers = answersOf(api);
    expect(answers.map((a) => [a.exampleId, a.taken])).toEqual([["ex-2", idOf(2)], ["ex-1", idOf(1)]]);
    expect(answers[1]!.facets).toEqual([{ facet: "cloze", input: "", attempts: ["たい"] }]);
    expect(answers[1]!.timeToAnswerMs).toBeGreaterThanOrEqual(0);
    expect(answers[1]!.timeToAnswerMs).toBeLessThan(60_000);
    expect(await learned(2)).toBeTruthy();
  });

  it("leaves a gap until a card is taken, then shows the Sentence with its verdict and translation", async () => {
    await toQuiz();
    const sentence = () => screen.getByRole("article");
    expect(within(sentence()).getByRole("img", { name: "blank" })).toBeTruthy();
    expect(sentence().querySelector("strong")).toBeNull();
    press("たい");
    expect(within(sentence()).queryByRole("img")).toBeNull();
    expect(sentence().querySelector("strong")!.dataset.verdict).toBe("miss");
    expect(within(sentence()).getByText("There is a cat.").lang).toBe("en");
    expect(screen.queryByText("生き物がそこにいる。")).toBeNull();
  });

  it("flies the right card off the mat into the gap, and raises it where it lies after a miss", async () => {
    await toQuiz();
    press("たい");
    expect(screen.getByRole("button", { name: "がいる" }).dataset.raised).toBe("true");
    expect(screen.getByRole("button", { name: "がいる" }).dataset.missed).toBeUndefined();
    expect(screen.getByRole("button", { name: "たい" }).dataset.missed).toBe("true");
    press("Next");
    press("を");
    expect(screen.queryByRole("button", { name: "を" })).toBeNull();
    expect(screen.getByRole("article").querySelector("strong")!.dataset.verdict).toBe("right");
  });

  it("takes one card only: the others can't be tapped after an answer", async () => {
    await toQuiz();
    press("たい");
    const mat = screen.getByRole("group", { name: "Cards on the mat" });
    expect(within(mat).getAllByRole<HTMLButtonElement>("button").every((b) => b.disabled)).toBe(true);
    expect(screen.queryByRole("button", { name: "Cards down" })).toBeNull();
  });

  it("turns the cards down to type instead, for every question until they are turned up", async () => {
    const api = await toTyping();
    expect(screen.queryByRole("button", { name: "がいる" })).toBeNull();
    answerGa();
    expect(screen.getByRole("status").textContent).toBe("Right.がいる there is (a living thing)");
    press("Next");
    expect(screen.getByLabelText("Answer")).toBeTruthy();
    press("Cards up");
    expect(screen.queryByLabelText("Answer")).toBeNull();
    take("を");
    await waitFor(() => expect(api.complete).toHaveBeenCalledOnce());
    expect(answersOf(api).map((a) => [a.taken, a.facets[0]!.input])).toEqual([[undefined, "が"], [idOf(2), ""]]);
  });

  it("shows the accepted answer after a typed miss", async () => {
    await toTyping();
    answerGa("ちがう");
    expect(screen.getByRole("status").textContent).toBe("It was がいる.The answer is ががいる there is (a living thing)");
  });

  it("explains a known wrong answer", async () => {
    const [facet] = gaIru.facets;
    const knownWrong = [answer("w", "を", { message: "いる takes が" })];
    const prompt = { ...gaIru, facets: [{ ...facet!, answerData: { ...facet!.answerData, knownWrong } }] };
    await open(apiOf({ batch: vi.fn(async () => batchOf([{ ...gaItem, prompt }])) }));
    press("Start");
    press("Turn it over");
    press(/^Take the/);
    press("Cards down");
    answerGa("を");
    expect(screen.getByRole("status").textContent).toContain("いる takes が The answer is が");
  });

  it("does not grade a try that is not an answer or matches an alternate, and keeps it as an attempt", async () => {
    const api = await toTyping();
    press("Check");
    expect((await screen.findByRole("alert")).textContent).toBe("type an answer first");
    answerGa("がー");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("that works, but we want the plain form"));
    expect(screen.queryByRole("status")).toBeNull();
    expect((screen.getByLabelText("Answer") as HTMLInputElement).value).toBe("");
    answerGa();
    press("Next");
    type("Answer", "を");
    press("Check");
    press("Next");
    await waitFor(() => expect(api.complete).toHaveBeenCalledOnce());
    expect(answersOf(api)[0]!.facets[0]!.attempts).toEqual(["", "がー"]);
  });

  it("converts romaji as it is typed, and refuses it when conversion is off", async () => {
    await toTyping();
    type("Answer", "ga");
    expect((screen.getByLabelText("Answer") as HTMLInputElement).value).toBe("が");
    cleanup();
    const off = batchOf(twoItems.items, { preferences: { convertRomaji: false, explanations: "english" } });
    await open(apiOf({ batch: vi.fn(async () => off) }));
    await lessons();
    bothLessons();
    press("Cards down");
    type("Answer", "ga");
    expect((screen.getByLabelText("Answer") as HTMLInputElement).value).toBe("ga");
    press("Check");
    expect((await screen.findByRole("alert")).textContent).toBe(SWITCH_TO_JAPANESE);
  });

  it("shows the Japanese Explanation instead of the translation when only that toggle is on", async () => {
    const japanese = batchOf(twoItems.items, { preferences: { convertRomaji: true, explanations: "japanese" } });
    await open(apiOf({ batch: vi.fn(async () => japanese) }));
    await lessons();
    bothLessons();
    expect(screen.getByText("生き物がそこにいる。").tagName).toBe("P");
    expect(screen.queryByText("There is a cat.")).toBeNull();
    press("がいる");
    expect(screen.getByText("There is a cat.")).toBeTruthy();
  });

  it("shows the translation before the answer when the Learner reads English, and no empty line without one", async () => {
    await toQuiz();
    expect(screen.getByRole("article").textContent).toBe("ねこいる。There is a cat.");
    cleanup();
    const bare = { ...gaItem, prompt: { ...gaIru, translationEn: null } };
    await open(apiOf({ batch: vi.fn(async () => batchOf([bare])) }));
    press("Start");
    press("Turn it over");
    press(/^Take the/);
    expect(screen.getByRole("article").children).toHaveLength(1);
  });

  it("moves the field up under the Sentence only while there is something to type, and leaves spelling alone", async () => {
    await toQuiz();
    const typing = () => document.querySelector<HTMLElement>(".mat-screen")!.dataset.typing;
    expect(typing()).toBeUndefined();
    press("Cards down");
    expect(typing()).toBe("true");
    expect(screen.getByLabelText("Answer").getAttribute("spellcheck")).toBe("false");
    answerGa();
    expect(typing()).toBeUndefined();
  });

  it("shows a failure to record the quiz", async () => {
    await toQuiz(apiOf({ complete: vi.fn(async () => Promise.reject(new Error("the quiz is not fully correct yet"))) }));
    await passQuiz();
    expect((await screen.findByRole("alert")).textContent).toBe("the quiz is not fully correct yet");
  });

  it("can send the quiz again after a failure", async () => {
    const complete = vi.fn(async (request: CompleteRequest) => ({ recorded: request.answers.length, story: { status: "counting" as const } }));
    complete.mockRejectedValueOnce(new Error("the quiz could not be saved"));
    await toQuiz(apiOf({ complete }));
    await passQuiz();
    await screen.findByRole("alert");
    press("Next");
    expect(await learned(2)).toBeTruthy();
  });
});

describe("check helpers", () => {
  it("maps the explanation toggle to what the question shows", () => {
    expect(shownByDefault("english", "説明")).toEqual({ translation: true, explanation: false });
    expect(shownByDefault("japanese", "説明")).toEqual({ translation: false, explanation: true });
    expect(shownByDefault("japanese", null)).toEqual({ translation: true, explanation: true });
    expect(shownByDefault("both", "説明")).toEqual({ translation: true, explanation: true });
  });

  it("explains leftover Latin letters differently when conversion is on", () => {
    const [facet] = gaIru.facets;
    expect(notAnswers([facet!], { cloze: "ga" }, true)[0]!.note).toBe("finish the kana first");
    expect(notAnswers([facet!], { cloze: "が" }, true)).toEqual([]);
  });
});

describe("talking to the API", () => {
  const reply = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
  afterEach(() => vi.unstubAllGlobals());
  const lastCall = () => vi.mocked(fetch).mock.calls.at(-1)!;

  it("loads the state and the batch", async () => {
    reply(state());
    expect((await learnApi.state()).batchSize).toBe(5);
    expect(lastCall()[0]).toBe("/api/learn/state");
    reply(twoItems);
    expect((await learnApi.batch()).items).toHaveLength(2);
    expect(lastCall()[0]).toBe("/api/learn/batch");
    await learnApi.batch("N3");
    expect(lastCall()[0]).toBe("/api/learn/batch?level=N3");
  });

  it("puts the levels, posts a skip and posts the quiz as JSON", async () => {
    reply(state());
    await learnApi.saveLevels(["N5"]);
    expect(lastCall()[0]).toBe("/api/learn/levels");
    expect(lastCall()[1]).toMatchObject({ method: "PUT", body: JSON.stringify({ levels: ["N5"] }) });
    reply({});
    await learnApi.skip(gaIru.studyItemId);
    expect(lastCall()[1]).toMatchObject({ method: "POST", body: JSON.stringify({ studyItemId: gaIru.studyItemId }) });
    reply({ recorded: 2, story: { status: "limit" } });
    expect(await learnApi.complete({ answers: [] })).toEqual({ recorded: 2, story: { status: "limit" } });
    expect(lastCall()[0]).toBe("/api/learn/complete");
  });

  it("marks a Batch Text read by its ID", async () => {
    reply({ read: true });
    await learnApi.markRead(TEXT_ID);
    expect(lastCall()[0]).toBe("/api/learn/batch-text/read");
    expect(lastCall()[1]).toMatchObject({ method: "POST", body: JSON.stringify({ textId: TEXT_ID }) });
  });

  it("throws the API's message, or the status text without one", async () => {
    reply({ message: "not a valid quiz" }, 400);
    await expect(learnApi.batch()).rejects.toThrow("not a valid quiz");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 401, statusText: "Unauthorized" })));
    await expect(learnApi.batch()).rejects.toThrow("Unauthorized");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500, statusText: "Internal Server Error" })));
    await expect(learnApi.batch()).rejects.toThrow("Learn could not load");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ message: "" }), { status: 400, statusText: "Bad Request" })));
    await expect(learnApi.batch()).rejects.toMatchObject({ message: "" });
  });
});

describe("the Batch Text after the quiz", () => {
  const toEnd = async (api: LearnApi) => {
    await open(api);
    await lessons();
    bothLessons();
    await passQuiz();
  };

  it("opens straight after the quiz, once the batch is in Reviews, with no button to press", async () => {
    const api = withText();
    await toEnd(api);
    expect(await screen.findByRole("heading", { name: "朝ごはん" })).toBeTruthy();
    expect(api.complete).toHaveBeenCalledOnce();
    expect(api.text).toHaveBeenCalledWith([idOf(2), idOf(3)]);
    expect(screen.queryByRole("heading", { name: /learned/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Read the story" })).toBeNull();
  });

  it("stays open when Next is pressed again while the quiz is being saved", async () => {
    let save = () => undefined as void;
    const saving = new Promise<void>((resolve) => (save = resolve));
    const complete = vi.fn(async ({ answers }: CompleteRequest) => {
      const first = complete.mock.calls.length === 1;
      await saving;
      return { recorded: answers.length, story: first ? writing : { status: "counting" as const } };
    });
    await toEnd(withText({ complete }));
    press("Next");
    fireEvent.keyDown(document.body, { key: "Enter" });
    await act(async () => save());
    expect(await screen.findByRole("heading", { name: "朝ごはん" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /learned/ })).toBeNull();
    expect(complete).toHaveBeenCalledOnce();
  });

  it("marks the text read on Done, then goes to the Tally", async () => {
    const api = withText();
    await toEnd(api);
    await screen.findByRole("heading", { name: "朝ごはん" });
    press("Done");
    await learned(2);
    expect(api.markRead).toHaveBeenCalledWith(TEXT_ID);
    expect(screen.queryByText("朝ごはん")).toBeNull();
  });

  it("offers one button to end the text, and leaves it Unread by the way to all stories", async () => {
    const api = withText();
    const leaveBy = vi.fn();
    render(<WayOutContext value={leaveBy}><LearnScreen api={api} /></WayOutContext>);
    await screen.findByRole("heading", { name: /new card/ });
    await lessons();
    bothLessons();
    await passQuiz();
    await screen.findByRole("heading", { name: "朝ごはん" });
    expect(leaveBy).toHaveBeenLastCalledWith({ to: "/reading", label: "All stories" });
    expect(within(document.querySelector<HTMLElement>(".mat-panel")!).getAllByRole("button").map((b) => b.textContent)).toEqual(["Done"]);
    expect(api.markRead).not.toHaveBeenCalled();
  });

  it("goes to the Tally even when marking the text read fails, since Reviews are done", async () => {
    const api = withText({ markRead: vi.fn(async () => Promise.reject(new Error("offline"))) });
    await toEnd(api);
    await screen.findByRole("heading", { name: "朝ごはん" });
    press("Done");
    await learned(2);
  });

  it("opens after a batch of one", async () => {
    await open(withText({ batch: vi.fn(async () => batchOf([gaItem])) }));
    press("Start");
    await onCard(1, 1);
    press("Turn it over");
    press(/^Take the/);
    take("がいる");
    expect(await screen.findByRole("heading", { name: "朝ごはん" })).toBeTruthy();
  });

  it("lays the cards of the first text beside the sheet while it is written", async () => {
    await toEnd(withText({ text: vi.fn(async () => ({ status: "writing" as const })) }));
    await screen.findByRole("heading", { name: "Writing your story" });
    const mat = within(screen.getByRole("list", { name: "Cards in this story" })).getAllByRole("listitem");
    expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
    expect(mat.map((c) => c.textContent)).toEqual(["を", "ほうが"]);
  });

  it("goes straight to the Tally before the Nth batch, and shows how far the next story is", async () => {
    const api = apiOf({ state: vi.fn(async () => state({ nextText: { done: 2, every: 3 } })) });
    await toEnd(api);
    await learned(2);
    expect(await screen.findByText("Next story: 2 / 3 batches")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(api.text).not.toHaveBeenCalled();
  });

  it("says it is counting until the count is loaded, never nothing", async () => {
    const api = apiOf({ state: vi.fn<LearnApi["state"]>().mockResolvedValueOnce(state()).mockReturnValue(new Promise(() => undefined)) });
    await toEnd(api);
    await learned(2);
    expect(screen.getByText("Counting your batches toward the next story.")).toBeTruthy();
  });

  it("never shows more batches than the story needs", () => {
    render(<TallyScreen tally={{ learned: 1, items: [] }} next={{ done: 4, every: 3 }} />);
    expect(screen.getByText("Next story: 3 / 3 batches")).toBeTruthy();
  });

  it("says why there is no story when the daily limit is used up", async () => {
    const api = apiOf({ complete: completes({ status: "limit" }) });
    await toEnd(api);
    await learned(2);
    expect(screen.getByRole("status").textContent).toContain("5 stories in the last 24 hours");
    expect(api.text).not.toHaveBeenCalled();
  });
});

const story1 = [storyCard(1, "がいる")];

describe("the reading screen", () => {
  const ready = () => withText();

  it("styles batch Words and earlier Words differently and hides the translation until tapped", async () => {
    render(<ReadingStep api={ready()} cards={story1} onDone={() => undefined} />);
    const batch = await screen.findByRole("button", { name: /水/ });
    expect(batch.getAttribute("data-highlight")).toBe("batch");
    expect(screen.getByRole("button", { name: /茶/ }).getAttribute("data-highlight")).toBe("earlier");
    expect(screen.queryByText("Water and tea.")).toBeNull();
    press("Show translation");
    expect(screen.getByRole("status", { name: "Translation" }).textContent).toBe("Water and tea.");
    expect(screen.queryByRole("list", { name: "Cards in this story" })).toBeNull();
    press("Back to the cards");
    expect(screen.getByRole("list", { name: "Cards in this story" })).toBeTruthy();
    press(/水/);
    await screen.findByRole("status", { name: "Lookup" });
    expect(screen.queryByText("Water and tea.")).toBeNull();
  });

  it("offers no translation for a Sentence that has none", async () => {
    const bare: TextView = { ...story, sentences: [{ ...story.sentences[0]!, translation: null }] };
    render(<ReadingStep api={withText({ text: vi.fn(async () => ({ status: "ready" as const, textId: TEXT_ID, text: bare })) })} cards={story1} onDone={() => undefined} />);
    await screen.findByRole("button", { name: /水/ });
    expect(screen.queryByRole("button", { name: "Show translation" })).toBeNull();
  });

  it("sets the story upright with furigana, and turns either off", async () => {
    render(<ReadingStep api={ready()} cards={story1} onDone={() => undefined} />);
    const sheet = await screen.findByRole("region", { name: "朝ごはん" });
    expect(sheet.dataset.upright).toBe("true");
    fireEvent.click(screen.getByRole("switch", { name: "Set upright" }));
    expect(sheet.dataset.upright).toBe("false");
    fireEvent.click(screen.getByRole("switch", { name: "Furigana" }));
    expect(sheet.querySelector("rt")).toBeNull();
  });

  it("looks a Word up when tapped", async () => {
    const api = ready();
    render(<ReadingStep api={api} cards={story1} onDone={() => undefined} />);
    fireEvent.click(await screen.findByRole("button", { name: /水/ }));
    expect((await screen.findByRole("status", { name: "Lookup" })).textContent).toContain("water");
    expect(api.lookUp).toHaveBeenCalledWith(idOf(1));
  });

  it("shows the job's real step on the sheet, and then the text on that same sheet", async () => {
    const text = vi.fn<LearnApi["text"]>().mockResolvedValueOnce({ status: "writing" }).mockResolvedValueOnce({ status: "checking" }).mockResolvedValue({ status: "ready", textId: TEXT_ID, text: story });
    render(<ReadingStep api={apiOf({ text })} cards={story1} onDone={() => undefined} pollMs={30} />);
    const sheet = screen.getByRole("region", { name: "Writing your story" });
    const step = () => within(sheet).getAllByRole("listitem").find((li) => li.getAttribute("aria-current") === "step")!.textContent;
    expect(step()).toBe("Writing it with your new cards");
    await waitFor(() => expect(step()).toBe("Checking it"));
    await screen.findByRole("heading", { name: "朝ごはん" });
    expect(text).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("region", { name: "朝ごはん" })).toBe(sheet);
    expect(within(sheet).getByRole("button", { name: /水/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Writing your story" })).toBeNull();
  });

  it("lifts each card as the line that uses it is written", async () => {
    render(<ReadingStep api={ready()} cards={[...story1, storyCard(2, "を")]} onDone={() => undefined} />);
    await screen.findByRole("heading", { name: "朝ごはん" });
    const beside = within(screen.getByRole("list", { name: "Cards in this story" })).getAllByRole("listitem");
    expect(beside.map((c) => [c.textContent, c.dataset.inked])).toEqual([["がいる", "true"], ["を", undefined]]);
  });

  it("shows the card of an underlined part, as one part, with its meaning", async () => {
    const api = ready();
    render(<ReadingStep api={api} cards={story1} onDone={() => undefined} />);
    const part = await screen.findByRole("button", { name: "がいる" });
    expect(part.getAttribute("data-highlight")).toBe("card");
    fireEvent.click(part);
    const card = screen.getByRole("status", { name: "Card" });
    expect(card.textContent).toBe("がいるmeans がいるN + がいる / がいる");
    expect(api.lookUp).not.toHaveBeenCalled();
  });

  it("says when a Word does not load", async () => {
    render(<ReadingStep api={withText({ lookUp: vi.fn(async () => Promise.reject(new Error("offline"))) })} cards={story1} onDone={() => undefined} />);
    fireEvent.click(await screen.findByRole("button", { name: /水/ }));
    expect((await screen.findByRole("status", { name: "Lookup" })).textContent).toBe("This did not load. Tap it again.");
  });

  it("says a late text waits on Today and in Reading, and going on marks nothing read", async () => {
    const api = apiOf();
    const onDone = vi.fn();
    render(<ReadingStep api={api} cards={story1} onDone={onDone} waitMs={5} pollMs={1} />);
    expect(screen.queryByText(/longer than usual/)).toBeNull();
    expect((await screen.findByText(/longer than usual/)).textContent).toContain("Today");
    expect(screen.queryByText("Checking it")).toBeNull();
    expect(screen.getByRole("link", { name: "Reading" }).getAttribute("href")).toBe("/reading");
    press("Done");
    expect(onDone).toHaveBeenCalledOnce();
    expect(api.markRead).not.toHaveBeenCalled();
  });

  it("gives up the moment the wait is over, not a moment after", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
    try {
      render(<ReadingStep api={apiOf()} cards={story1} onDone={() => undefined} waitMs={0} pollMs={1} />);
      await screen.findByText(/longer than usual/);
    } finally {
      now.mockRestore();
    }
  });

  it("says the text is late when asking for it fails", async () => {
    const text = vi.fn<LearnApi["text"]>().mockRejectedValue(new Error("offline"));
    render(<ReadingStep api={apiOf({ text })} cards={story1} onDone={() => undefined} />);
    await screen.findByText(/longer than usual/);
  });

  it("stops asking once the Learner has left the screen", async () => {
    const text = vi.fn<LearnApi["text"]>().mockResolvedValue({ status: "writing" });
    const { unmount } = render(<ReadingStep api={apiOf({ text })} cards={story1} onDone={() => undefined} pollMs={1} />);
    await waitFor(() => expect(text.mock.calls.length).toBeGreaterThan(1));
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 20));
    const settled = text.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(text).toHaveBeenCalledTimes(settled);
  });

  it("sets a Word's reading over it, and nothing over a Word that has none", async () => {
    render(<ReadingStep api={ready()} cards={story1} onDone={() => undefined} />);
    expect((await screen.findByRole("button", { name: /水/ })).querySelector("rt")?.textContent).toBe("みず");
    expect(screen.getByRole("button", { name: /茶/ }).querySelector("rt")).toBeNull();
  });

  it("leaves a Word that is in no batch plain", async () => {
    const plain: TextView = { ...story, sentences: [{ ...story.sentences[0]!, runs: [{ text: "水", reading: null, wordId: idOf(1), highlight: null, card: null }] }] };
    render(<ReadingStep api={withText({ text: vi.fn(async () => ({ status: "ready" as const, textId: TEXT_ID, text: plain })) })} cards={story1} onDone={() => undefined} />);
    const word = await screen.findByRole("button", { name: /水/ });
    expect(word.getAttribute("data-highlight")).toBe("none");
  });

  it("shows a looked-up Word's reading beside it, and no gap when it has none", async () => {
    render(<ReadingStep api={ready()} cards={story1} onDone={() => undefined} />);
    fireEvent.click(await screen.findByRole("button", { name: /水/ }));
    expect((await screen.findByRole("status", { name: "Lookup" })).querySelector("span")?.textContent).toBe("みず");
    cleanup();
    const bare = withText({ lookUp: vi.fn(async () => ({ label: "水", reading: null, meanings: ["water"] })) });
    render(<ReadingStep api={bare} cards={story1} onDone={() => undefined} />);
    fireEvent.click(await screen.findByRole("button", { name: /水/ }));
    expect((await screen.findByRole("status", { name: "Lookup" })).querySelector("span")).toBeNull();
  });
});

describe("Learn by keyboard", () => {
  const key = (k: string, on: Element = document.body) => fireEvent.keyDown(on, { key: k });
  const markOn = (name: string) => screen.getByRole("button", { name }).querySelector("kbd")?.textContent;

  it("goes from the start to the quiz on Enter alone", async () => {
    await open();
    expect(markOn("Start")).toBe("↵");
    key("Enter");
    await onCard(1, 2);
    expect(markOn("Turn it over")).toBe("↵");
    key("Enter");
    expect(markOn("Next card")).toBe("↵");
    expect(markOn("Mark as Known")).toBeUndefined();
    key("Enter");
    await onCard(2, 2);
    key("Enter");
    key("Enter");
    press("がいる");
    expect(markOn("Next")).toBe("↵");
    key("Enter");
    await toTake(1);
  });

  it("puts the cursor in the field of each typed question, checks on Enter and moves on with Enter", async () => {
    const api = await open();
    await lessons();
    bothLessons();
    press("Cards down");
    for (const value of ["が", "を"]) {
      const field = screen.getByLabelText("Answer");
      expect(document.activeElement).toBe(field);
      expect(markOn("Check")).toBe("↵");
      type("Answer", value);
      expect(key("1", field)).toBe(true);
      key("Enter", field);
      expect(screen.getByRole("status").textContent).toContain("Right.");
      key("Enter");
    }
    await waitFor(() => expect(api.complete).toHaveBeenCalledOnce());
    await learned(2);
    await waitFor(() => expect((screen.getByRole("button", { name: "Keep going" }) as HTMLButtonElement).disabled).toBe(false));
    key("Enter");
    await onCard(1, 2);
  });
});

describe("showcase mode", () => {
  const tally = { learned: 1, items: [] };
  const next = { done: 1, every: 3 } as const;
  it.each([
    ["off", "in this showcase"],
    ["account", "need an account"],
  ] as const)("promises no story on the wrap-up when stories are %s", (stories, notice) => {
    render(<TallyScreen tally={tally} next={next} stories={stories} />);
    expect(screen.getByRole("status").textContent).toContain(notice);
    expect(screen.queryByText(/next story/i)).toBeNull();
  });
  it("counts toward the next story for somebody who gets them", () => {
    render(<TallyScreen tally={tally} next={next} stories="on" />);
    expect(screen.getByText("Next story: 1 / 3 batches")).toBeTruthy();
  });
  it("says nothing by default", () => {
    render(<TallyScreen tally={tally} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText("You marked every card as Known.")).toBeNull();
  });
});
