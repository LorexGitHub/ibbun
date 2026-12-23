// why: @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Screen } from "@ibbun/ui";
import { StudyItemId } from "@ibbun/shared";
import type { Batch, QuizAnswer, QuizPrompt, State, TextView } from "../contract.ts";
import { parsed } from "../server/parsed.ts";
import { learnApi, type LearnApi } from "./learn-client.ts";
import { notAnswers, shownByDefault, SWITCH_TO_JAPANESE } from "./check.ts";
import { batchWater, faceOf, glyphSize, HIGH_WATER, isOver, metShare, tallyOf } from "./batch-view.ts";
import { LearnScreen } from "./LearnScreen.tsx";
import { TallyScreen } from "./TallyScreen.tsx";
import { ReadingStep } from "./ReadingStep.tsx";
import { answered, isFinished, startQuiz, type Given } from "./queue.ts";

vi.mock("@ibbun/ui", async (original) => {
  const ui = await original<typeof import("@ibbun/ui")>();
  return { ...ui, Screen: vi.fn(ui.Screen) };
});

const water = () => vi.mocked(Screen).mock.lastCall![0].water;

afterEach(cleanup);

const answer = (id: string, written: string, extra: object = {}) => ({ id, written, reading: null, message: null, ...extra });
const idOf = (n: number) => parsed(StudyItemId, `00000000-0000-4000-8000-00000000000${n}`);
const TEXT_ID = "00000000-0000-4000-8000-0000000000f1";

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
};

const woNomu: QuizPrompt = {
  ...gaIru,
  studyItemId: idOf(2),
  exampleId: "ex-2",
  sentence: { before: "水", target: "を", after: "飲む。" },
  translationEn: "I drink water.",
  facets: [{ facet: "cloze", answerData: { facet: "japanese", accepted: [answer("a2", "を")], alternates: [], knownWrong: [] } }],
};

const lessonOf = (prompt: QuizPrompt, title: string, extra: object = {}) => ({
  studyItemId: prompt.studyItemId,
  title,
  meaning: "there is (a living thing)",
  formation: ["N + がいる"],
  casualForms: [],
  notes: null,
  japaneseExplanation: null,
  example: { japanese: prompt.sentence.before + prompt.sentence.target + prompt.sentence.after, translationEn: prompt.translationEn },
  ...extra,
});

const batchOf = (items: Batch["items"], over: Partial<Batch> = {}): Batch => ({
  preferences: { convertRomaji: true, explanations: "english" },
  items,
  ...over,
});

const state = (over: Partial<State> = {}): State => ({ activeLevels: ["N5"], batchSize: 5, ...over });

const gaItem = { lesson: lessonOf(gaIru, "〜がいる", { casualForms: ["がいる"], notes: "for living things", japaneseExplanation: "生き物がいる。" }), prompt: gaIru };
const woItem = { lesson: lessonOf(woNomu, "〜を", { meaning: "marks the object", formation: ["N + を + V"] }), prompt: woNomu };
const twoItems = batchOf([gaItem, woItem]);
const niItem = (() => {
  const prompt: QuizPrompt = { ...woNomu, studyItemId: idOf(4), exampleId: "ex-4" };
  return { lesson: lessonOf(prompt, "〜に"), prompt };
})();

const story: TextView = {
  title: "朝ごはん",
  sentences: [
    {
      id: "00000000-0000-4000-8000-0000000000a1",
      runs: [
        { text: "水", reading: "みず", wordId: idOf(1), highlight: "batch" },
        { text: "茶", reading: null, wordId: idOf(3), highlight: "earlier" },
        { text: "。", reading: null, wordId: null, highlight: null },
      ],
      translation: "Water and tea.",
    },
  ],
};

const apiOf = (over: Partial<LearnApi> = {}): LearnApi => ({
  state: vi.fn(async () => state()),
  batch: vi.fn(async () => twoItems),
  now: vi.fn(async () => twoItems),
  saveLevels: vi.fn(async () => state()),
  skip: vi.fn(async () => undefined),
  complete: vi.fn(async (request) => request.answers.length),
  startText: vi.fn(async () => false),
  text: vi.fn(async () => ({ status: "preparing" as const })),
  markRead: vi.fn(async () => undefined),
  lookUp: vi.fn(async () => ({ label: "水", reading: "みず", meanings: ["water"] })),
  ...over,
});

const withText = (over: Partial<LearnApi> = {}) =>
  apiOf({ startText: vi.fn(async () => true), text: vi.fn(async () => ({ status: "ready" as const, textId: TEXT_ID, text: story })), ...over });

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const open = async (api = apiOf()) => {
  render(<LearnScreen api={api} />);
  await screen.findByRole("heading", { name: "Learn" });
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

const lessons = async () => {
  press("Start");
  await screen.findByText("1 / 2");
};
const bothLessons = () => {
  press("Not yet");
  press("Next");
  press("Not yet");
  press("Start quiz");
};
const passQuiz = async () => {
  type("Answer", "が");
  press("Check");
  await screen.findByText("Correct");
  press("Next");
  type("Answer", "を");
  press("Check");
  await screen.findByText("Correct");
  press("Next");
};
const learned = (n: number) => screen.findByRole("heading", { name: `${n} learned` });

describe("the quiz queue", () => {
  const given = (passed: boolean, input = "x"): Given[] => [{ facet: "cloze", input, passed, attempts: [] }];

  it("keeps a correct answer and finishes when nothing is left", () => {
    const quiz = answered(startQuiz([gaIru]), given(true, "が"), 1200);
    expect(isFinished(quiz)).toBe(true);
    expect(quiz.answers).toEqual([{ studyItemId: gaIru.studyItemId, exampleId: "ex-1", facets: [{ facet: "cloze", input: "が", attempts: [] }], timeToAnswerMs: 1200 }]);
  });

  it("sends a miss to the back and keeps the wrong tries for the final answer", () => {
    let quiz = answered(startQuiz([gaIru, woNomu]), given(false, "ちがう"), 5);
    expect(quiz.queue.map((p) => p.exampleId)).toEqual(["ex-2", "ex-1"]);
    expect(quiz.answers).toEqual([]);
    quiz = answered(quiz, given(true, "を"), 5);
    quiz = answered(quiz, [{ facet: "cloze", input: "が", passed: true, attempts: ["がー"] }], 7);
    expect(isFinished(quiz)).toBe(true);
    expect(quiz.answers[1]!.facets).toEqual([{ facet: "cloze", input: "が", attempts: ["ちがう", "がー"] }]);
  });

  it("counts every answer it takes, right or missed", () => {
    expect(startQuiz([gaIru]).asked).toBe(0);
    let quiz = answered(startQuiz([gaIru]), given(false), 5);
    quiz = answered(quiz, given(true), 5);
    expect(quiz.asked).toBe(2);
  });

  it("ignores an answer when no question is left", () => {
    const quiz = startQuiz([]);
    expect(answered(quiz, [], 1)).toBe(quiz);
  });
});

describe("a batch as the screens show it", () => {
  it("shows a Grammar Point by its title, nothing that gives it away", () => {
    expect(faceOf(gaItem)).toEqual({ id: idOf(1), title: "〜がいる" });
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
        { id: idOf(1), title: "〜がいる", known: false },
        { id: idOf(2), title: "〜を", known: true },
      ],
    });
  });
});

describe("the Learn screen", () => {
  it("shows the level Learn draws from, no type to choose, and the next Grammar Points without their meanings", async () => {
    await open();
    expect(checked("N5")).toBe(true);
    expect(checked("N4")).toBe(false);
    expect(screen.getByRole("radio", { name: "Unlevelled" })).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    const cards = within(screen.getByRole("list", { name: "Next up" })).getAllByRole("listitem");
    expect(cards.map((c) => c.textContent)).toEqual(["〜がいる", "〜を"]);
    expect(screen.queryByText("there is (a living thing)")).toBeNull();
    expect(screen.queryByText(/today|budget/i)).toBeNull();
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

  it("says nothing new is left for an empty batch, without sending the Learner away", async () => {
    await open(apiOf({ batch: vi.fn(async () => batchOf([])) }));
    expect(screen.getByText("Nothing new is left at this level. Choose another level above, or keep what you learned fresh.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Start Reviews" }).getAttribute("href")).toBe("/reviews");
    expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Next up" })).toBeNull();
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
  it("shows the Grammar Point alone, then its formation, casual form, notes and Example in place", async () => {
    await open();
    await lessons();
    expect(screen.getByRole("heading", { name: "〜がいる" })).toBeTruthy();
    expect(screen.queryByText("there is (a living thing)")).toBeNull();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    press("I know this");
    expect(screen.getByRole("heading", { name: "〜がいる" })).toBeTruthy();
    expect(screen.getByText("there is (a living thing)")).toBeTruthy();
    const details = Object.fromEntries([...document.querySelectorAll(".lesson-details > div")].map((d) => [d.querySelector("dt")!.textContent, d.querySelector("dd")!.textContent]));
    expect(details).toEqual({ Formation: "N + がいる", "Casual form": "がいる", Notes: "for living things" });
    expect(screen.getByText("生き物がいる。").className).toBe("jp lesson-explanation");
    expect(screen.getByText("ねこがいる。")).toBeTruthy();
    expect(screen.getByText("There is a cat.").tagName).toBe("P");
    expect(screen.getByRole("button", { name: "Mark as Known" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Not yet" })).toBeNull();
    press("Next");
    expect(screen.getByText("2 / 2")).toBeTruthy();
  });

  it("leaves out the casual form and notes a Grammar Point does not have", async () => {
    await open();
    await lessons();
    press("Not yet");
    press("Next");
    press("Not yet");
    expect(screen.getByText("Formation")).toBeTruthy();
    expect(screen.queryByText("Casual form")).toBeNull();
    expect(screen.queryByText("Notes")).toBeNull();
    expect(screen.queryByText(/Strokes|On'yomi|Part of speech/)).toBeNull();
  });

  it("counts up against the batch's fixed size, whatever is marked as Known", async () => {
    const api = await open(apiOf({ batch: vi.fn(async () => batchOf([gaItem, woItem, niItem])) }));
    press("Start");
    expect(await screen.findByText("1 / 3")).toBeTruthy();
    expect(screen.queryByText(/Lesson/)).toBeNull();
    press("I know this");
    press("Mark as Known");
    await waitFor(() => expect(api.skip).toHaveBeenCalledWith(gaIru.studyItemId, false));
    expect(await screen.findByText("2 / 3")).toBeTruthy();
    press("Not yet");
    press("Next");
    expect(screen.getByText("3 / 3")).toBeTruthy();
  });

  it("leaves an item marked as Known out of the quiz", async () => {
    await open();
    await lessons();
    press("I know this");
    press("Mark as Known");
    await screen.findByText("2 / 2");
    press("Not yet");
    press("Start quiz");
    expect(screen.getByText("1 left")).toBeTruthy();
  });

  it("ends on the Tally when every item was marked as Known, with no text to read", async () => {
    const api = await open(withText({ batch: vi.fn(async () => batchOf([gaItem])) }));
    press("Start");
    await act(async () => undefined);
    press("Not yet");
    press("Mark as Known");
    await waitFor(() => expect(api.skip).toHaveBeenCalledOnce());
    await learned(0);
    expect(within(screen.getByRole("list", { name: "This batch" })).getByRole("listitem").textContent).toBe("〜がいるKnown");
    expect(screen.queryByRole("heading", { name: "Reading" })).toBeNull();
    expect(api.complete).not.toHaveBeenCalled();
  });

  it("ends on the Tally when every item of a longer batch was marked as Known", async () => {
    const api = await open(apiOf());
    await lessons();
    press("Not yet");
    press("Mark as Known");
    await screen.findByText("2 / 2");
    press("Not yet");
    press("Mark as Known");
    await learned(0);
    expect(api.skip).toHaveBeenCalledTimes(2);
    expect(api.complete).not.toHaveBeenCalled();
  });

  it("leaves out the formation a Grammar Point does not have", async () => {
    const bare = { lesson: lessonOf(gaIru, "〜がいる", { formation: [] }), prompt: gaIru };
    await open(apiOf({ batch: vi.fn(async () => batchOf([bare])) }));
    press("Start");
    await screen.findByText("1 / 1");
    press("Not yet");
    expect(screen.getByText("there is (a living thing)")).toBeTruthy();
    expect(screen.queryByText("Formation")).toBeNull();
  });

  it("shows a failure to mark an item as Known", async () => {
    await open(apiOf({ skip: vi.fn(async () => Promise.reject(new Error("try again"))) }));
    await lessons();
    press("Not yet");
    press("Mark as Known");
    expect((await screen.findByRole("alert")).textContent).toBe("try again");
    expect(screen.getByText("1 / 2")).toBeTruthy();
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
    expect(rows.map((r) => r.textContent)).toEqual(["〜がいるLearned", "〜をLearned"]);
    expect(screen.getByRole("link", { name: "Done for now" }).getAttribute("href")).toBe("/");
    expect(screen.queryByRole("button", { name: "Read the story" })).toBeNull();
  });

  it("keeps going with the next batch, as often as the Learner likes", async () => {
    const api = await toTally();
    await waitFor(() => expect(api.batch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect((screen.getByRole("button", { name: "Keep going" }) as HTMLButtonElement).disabled).toBe(false));
    press("Keep going");
    expect(await screen.findByText("1 / 2")).toBeTruthy();
    expect(api.startText).toHaveBeenCalledTimes(2);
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
    expect(await screen.findByText("1 / 1")).toBeTruthy();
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
    await screen.findByText("1 / 2");
    expect(api.now).toHaveBeenCalledWith(idOf(2));
    expect(screen.queryByRole("radio", { name: "N5" })).toBeNull();
    press("I know this");
    press("Mark as Known");
    await waitFor(() => expect(api.skip).toHaveBeenCalledWith(gaIru.studyItemId, true));
  });

  it("sends the quiz as Learn now and ends on the Tally when it has no Batch Text", async () => {
    const api = apiOf();
    render(<LearnScreen api={api} nowId={idOf(2)} />);
    await screen.findByText("1 / 2");
    bothLessons();
    await passQuiz();
    await waitFor(() => expect(api.complete).toHaveBeenCalledOnce());
    expect(vi.mocked(api.complete).mock.calls[0]![0].now).toBe(true);
    expect(await learned(2)).toBeTruthy();
  });

  it("has a Batch Text like any other batch: it asks for one and opens it after the quiz", async () => {
    const api = withText();
    render(<LearnScreen api={api} nowId={idOf(2)} />);
    await screen.findByText("1 / 2");
    expect(api.startText).toHaveBeenCalledWith([idOf(1), idOf(2)]);
    bothLessons();
    await passQuiz();
    expect(await screen.findByText("朝ごはん")).toBeTruthy();
    expect(api.text).toHaveBeenCalledWith([idOf(1), idOf(2)]);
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
  const answerGa = (value = "が") => {
    type("Answer", value);
    press("Check");
  };

  it("asks a miss again until it is right, then records the quiz with the tries", async () => {
    const api = await toQuiz();
    answerGa("ちがう");
    expect((await screen.findByRole("status")).textContent).toContain("Not quite");
    expect(screen.getByRole("status").textContent).toContain("が");
    press("Next");
    type("Answer", "を");
    press("Check");
    await screen.findByText("Correct");
    press("Next");
    expect(screen.getByText("1 left")).toBeTruthy();
    answerGa();
    await screen.findByText("Correct");
    press("Next");
    await waitFor(() => expect(api.complete).toHaveBeenCalledOnce());
    const { answers } = vi.mocked(api.complete).mock.calls[0]![0] as { answers: QuizAnswer[] };
    expect(answers.map((a) => a.exampleId)).toEqual(["ex-2", "ex-1"]);
    expect(answers[1]).toMatchObject({ studyItemId: gaIru.studyItemId, facets: [{ facet: "cloze", input: "が", attempts: ["ちがう"] }] });
    expect(answers[1]!.timeToAnswerMs).toBeGreaterThanOrEqual(0);
    expect(answers[1]!.timeToAnswerMs).toBeLessThan(60_000);
    expect(await learned(2)).toBeTruthy();
  });

  it("names the one answer field, and marks a checked answer right or missed", async () => {
    await toQuiz();
    expect([...document.querySelectorAll(".field > .caps")].map((label) => label.textContent)).toEqual(["Answer"]);
    answerGa("ちがう");
    const status = await screen.findByRole("status");
    expect([...status.querySelectorAll(".answer")].map((line) => line.className)).toEqual(["answer answer--miss"]);
    expect(status.querySelector(".answer")!.textContent).toContain("wrong. It is が");
    expect(status.querySelector('p[lang="en"]')!.textContent).toBe("There is a cat.");
    expect(status.querySelector('p[lang="ja"]')!.textContent).toBe("生き物がそこにいる。");
  });

  it("blanks the particle of the sentence until it is checked", async () => {
    const { container } = render(<LearnScreen api={apiOf()} />);
    await screen.findByRole("heading", { name: "Learn" });
    await lessons();
    bothLessons();
    const sentence = () => container.querySelector(".sentence")!;
    expect(sentence().querySelector('[aria-label="blank"]')).toBeTruthy();
    expect(sentence().querySelector("strong")).toBeNull();
    answerGa();
    expect(sentence().querySelector("strong")!.textContent).toBe("が");
  });

  it("does not grade a try that is not an answer or matches an alternate, and keeps it as an attempt", async () => {
    const api = await toQuiz();
    press("Check");
    expect((await screen.findByRole("alert")).textContent).toBe("type an answer first");
    answerGa("がー");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("that works, but we want the plain form"));
    expect(screen.queryByRole("status")).toBeNull();
    expect((screen.getByLabelText("Answer") as HTMLInputElement).value).toBe("");
    answerGa();
    await screen.findByText("Correct");
    press("Next");
    type("Answer", "を");
    press("Check");
    await screen.findByText("Correct");
    press("Next");
    await waitFor(() => expect(api.complete).toHaveBeenCalledOnce());
    const { answers } = vi.mocked(api.complete).mock.calls[0]![0] as { answers: QuizAnswer[] };
    expect(answers[0]!.facets[0]!.attempts).toEqual(["", "がー"]);
  });

  it("converts romaji as it is typed, and refuses it when conversion is off", async () => {
    await toQuiz();
    type("Answer", "ga");
    expect((screen.getByLabelText("Answer") as HTMLInputElement).value).toBe("が");
    cleanup();
    const off = batchOf(twoItems.items, { preferences: { convertRomaji: false, explanations: "english" } });
    await open(apiOf({ batch: vi.fn(async () => off) }));
    await lessons();
    bothLessons();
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
  });

  it("shows a failure to record the quiz", async () => {
    await toQuiz(apiOf({ complete: vi.fn(async () => Promise.reject(new Error("the quiz is not fully correct yet"))) }));
    answerGa();
    press("Next");
    type("Answer", "を");
    press("Check");
    press("Next");
    expect((await screen.findByRole("alert")).textContent).toBe("the quiz is not fully correct yet");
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
    reply({ recorded: 2 });
    expect(await learnApi.complete({ answers: [] })).toBe(2);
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
    expect(api.startText).toHaveBeenCalledWith([idOf(1), idOf(2)]);
    bothLessons();
    await passQuiz();
  };

  it("opens straight after the quiz, once the batch is in Reviews, with no button to press", async () => {
    const api = withText();
    await toEnd(api);
    expect(await screen.findByText("朝ごはん")).toBeTruthy();
    expect(api.complete).toHaveBeenCalledOnce();
    expect(api.text).toHaveBeenCalledWith([idOf(1), idOf(2)]);
    expect(screen.queryByRole("heading", { name: /learned/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Read the story" })).toBeNull();
  });

  it("marks the text read on Done, then goes to the Tally", async () => {
    const api = withText();
    await toEnd(api);
    await screen.findByText("朝ごはん");
    press("Done");
    await learned(2);
    expect(api.markRead).toHaveBeenCalledWith(TEXT_ID);
    expect(screen.queryByRole("heading", { name: "Reading" })).toBeNull();
  });

  it("leaves the text Unread when it is skipped, and still goes to the Tally", async () => {
    const api = withText();
    await toEnd(api);
    await screen.findByText("朝ごはん");
    press("Skip reading");
    await learned(2);
    expect(api.markRead).not.toHaveBeenCalled();
  });

  it("goes to the Tally even when marking the text read fails, since Reviews are done", async () => {
    const api = withText({ markRead: vi.fn(async () => Promise.reject(new Error("offline"))) });
    await toEnd(api);
    await screen.findByText("朝ごはん");
    press("Done");
    await learned(2);
  });

  it("opens after a batch of one", async () => {
    await open(withText({ batch: vi.fn(async () => batchOf([gaItem])), complete: vi.fn(async () => 1) }));
    press("Start");
    press("Not yet");
    press("Start quiz");
    type("Answer", "が");
    press("Check");
    await screen.findByText("Correct");
    press("Next");
    expect(await screen.findByText("朝ごはん")).toBeTruthy();
  });

  it("goes straight to the Tally when the batch got no Batch Text, or asking for one failed", async () => {
    const none = apiOf();
    await toEnd(none);
    await learned(2);
    expect(none.text).not.toHaveBeenCalled();
    cleanup();
    const failing = withText({ startText: vi.fn(async () => Promise.reject(new Error("no queue"))) });
    await toEnd(failing);
    await learned(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(failing.text).not.toHaveBeenCalled();
  });
});

describe("the reading screen", () => {
  const ready = () => withText();

  it("styles batch Words and earlier Words differently and hides the translation until tapped", async () => {
    render(<ReadingStep api={ready()} ids={[idOf(1)]} onDone={() => undefined} />);
    const batch = await screen.findByRole("button", { name: /水/ });
    expect(batch.getAttribute("data-highlight")).toBe("batch");
    expect(screen.getByRole("button", { name: /茶/ }).getAttribute("data-highlight")).toBe("earlier");
    expect(screen.queryByText("Water and tea.")).toBeNull();
    press("Show translation");
    expect(screen.getByText("Water and tea.")).toBeTruthy();
  });

  it("looks a Word up when tapped", async () => {
    const api = ready();
    render(<ReadingStep api={api} ids={[idOf(1)]} onDone={() => undefined} />);
    fireEvent.click(await screen.findByRole("button", { name: /水/ }));
    expect((await screen.findByRole("status", { name: "Lookup" })).textContent).toContain("water");
    expect(api.lookUp).toHaveBeenCalledWith(idOf(1));
  });

  it("keeps asking until the text is approved", async () => {
    const text = vi.fn<LearnApi["text"]>().mockResolvedValueOnce({ status: "preparing" }).mockResolvedValue({ status: "ready", textId: TEXT_ID, text: story });
    render(<ReadingStep api={apiOf({ text })} ids={[idOf(1)]} onDone={() => undefined} pollMs={1} />);
    expect(screen.getByText("Preparing your story…")).toBeTruthy();
    expect(screen.queryByText(/still being prepared/)).toBeNull();
    await screen.findByText("朝ごはん");
    expect(text).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Preparing your story…")).toBeNull();
    expect(screen.queryByText(/still being prepared/)).toBeNull();
  });

  it("says a late text waits on Today and in Reading, and skipping it marks nothing read", async () => {
    const api = apiOf();
    const onDone = vi.fn();
    render(<ReadingStep api={api} ids={[idOf(1)]} onDone={onDone} waitMs={5} pollMs={1} />);
    expect(screen.queryByText(/still being prepared/)).toBeNull();
    expect((await screen.findByText(/still being prepared/)).textContent).toContain("Today");
    expect(screen.queryByText("Preparing your story…")).toBeNull();
    expect(screen.getByRole("link", { name: "Reading" }).getAttribute("href")).toBe("/reading");
    expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
    press("Skip reading");
    expect(onDone).toHaveBeenCalledOnce();
    expect(api.markRead).not.toHaveBeenCalled();
  });

  it("gives up the moment the wait is over, not a moment after", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
    try {
      render(<ReadingStep api={apiOf()} ids={[idOf(1)]} onDone={() => undefined} waitMs={0} pollMs={1} />);
      await screen.findByText(/still being prepared/);
    } finally {
      now.mockRestore();
    }
  });

  it("says the text is late when asking for it fails", async () => {
    const text = vi.fn<LearnApi["text"]>().mockRejectedValue(new Error("offline"));
    render(<ReadingStep api={apiOf({ text })} ids={[idOf(1)]} onDone={() => undefined} />);
    await screen.findByText(/still being prepared/);
    expect(screen.queryByText("Preparing your story…")).toBeNull();
  });

  it("stops asking once the Learner has left the screen", async () => {
    const text = vi.fn<LearnApi["text"]>().mockResolvedValue({ status: "preparing" });
    const { unmount } = render(<ReadingStep api={apiOf({ text })} ids={[idOf(1)]} onDone={() => undefined} pollMs={1} />);
    await waitFor(() => expect(text.mock.calls.length).toBeGreaterThan(1));
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 20));
    const settled = text.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(text).toHaveBeenCalledTimes(settled);
  });

  it("sets a Word's reading over it, and nothing over a Word that has none", async () => {
    render(<ReadingStep api={ready()} ids={[idOf(1)]} onDone={() => undefined} />);
    expect((await screen.findByRole("button", { name: /水/ })).querySelector("rt")?.textContent).toBe("みず");
    expect(screen.getByRole("button", { name: /茶/ }).querySelector("rt")).toBeNull();
  });

  it("leaves a Word that is in no batch plain", async () => {
    const plain: TextView = { ...story, sentences: [{ ...story.sentences[0]!, runs: [{ text: "水", reading: null, wordId: idOf(1), highlight: null }] }] };
    render(<ReadingStep api={withText({ text: vi.fn(async () => ({ status: "ready" as const, textId: TEXT_ID, text: plain })) })} ids={[idOf(1)]} onDone={() => undefined} />);
    const word = await screen.findByRole("button", { name: /水/ });
    expect(word.getAttribute("data-highlight")).toBe("none");
    expect(word.getAttribute("style")).toBeNull();
  });

  it("shows a looked-up Word's reading beside it, and no gap when it has none", async () => {
    render(<ReadingStep api={ready()} ids={[idOf(1)]} onDone={() => undefined} />);
    fireEvent.click(await screen.findByRole("button", { name: /水/ }));
    expect((await screen.findByRole("status", { name: "Lookup" })).querySelector("span")?.textContent).toBe(" みず");
    cleanup();
    const bare = withText({ lookUp: vi.fn(async () => ({ label: "水", reading: null, meanings: ["water"] })) });
    render(<ReadingStep api={bare} ids={[idOf(1)]} onDone={() => undefined} />);
    fireEvent.click(await screen.findByRole("button", { name: /水/ }));
    expect((await screen.findByRole("status", { name: "Lookup" })).querySelector("span")).toBeNull();
  });
});

describe("Learn by keyboard", () => {
  const key = (k: string, on: Element = document.body) => fireEvent.keyDown(on, { key: k });
  const markOn = (name: string) => screen.getByRole("button", { name }).querySelector("kbd")?.textContent;

  it("starts on Enter, answers a card with 1 or 2, and moves on with Enter", async () => {
    await open();
    expect(markOn("Start")).toBe("↵");
    key("Enter");
    await screen.findByText("1 / 2");
    expect([markOn("Not yet"), markOn("I know this")]).toEqual(["1", "2"]);

    key("1");
    expect(screen.getByRole("button", { name: "Mark as Known" })).toBeTruthy();
    expect(markOn("Next")).toBe("↵");
    expect(markOn("Mark as Known")).toBeUndefined();
    key("Enter");
    expect(screen.getByText("2 / 2")).toBeTruthy();

    key("2");
    expect(screen.getByRole("button", { name: "Mark as Known" })).toBeTruthy();
    key("Enter");
    expect(screen.getByRole("heading", { name: "Quiz" })).toBeTruthy();
  });

  it("puts the cursor in the field of each question, checks on Enter and moves on with Enter", async () => {
    const api = await open();
    await lessons();
    bothLessons();

    const field = screen.getByLabelText("Answer");
    expect(document.activeElement).toBe(field);
    expect(markOn("Check")).toBe("↵");
    type("Answer", "が");
    key("Enter", field);
    await screen.findByText("Correct");
    expect(markOn("Next")).toBe("↵");
    key("Enter");

    expect(document.activeElement).toBe(screen.getByLabelText("Answer"));
    type("Answer", "を");
    key("Enter", screen.getByLabelText("Answer"));
    await screen.findByText("Correct");
    key("Enter");
    await waitFor(() => expect(api.complete).toHaveBeenCalledOnce());

    await learned(2);
    await waitFor(() => expect((screen.getByRole("button", { name: "Keep going" }) as HTMLButtonElement).disabled).toBe(false));
    expect(markOn("Keep going")).toBe("↵");
    key("Enter");
    expect(await screen.findByText("1 / 2")).toBeTruthy();
  });

  it("types a digit into the answer instead of taking it as a key", async () => {
    await open();
    await lessons();
    bothLessons();
    expect(key("1", screen.getByLabelText("Answer"))).toBe(true);
    expect(screen.getByRole("heading", { name: "Quiz" })).toBeTruthy();
  });
});

describe("showcase mode", () => {
  afterEach(() => vi.unstubAllEnvs());
  const tally = { learned: 1, items: [] };
  it("says Batch Texts are off on the wrap-up", () => {
    vi.stubEnv("VITE_SHOWCASE", "1");
    render(<TallyScreen tally={tally} onMore={null} />);
    expect(screen.getByRole("status").textContent).toContain("in this showcase");
  });
  it("says nothing by default", () => {
    render(<TallyScreen tally={tally} onMore={null} />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("Learn in Tide", () => {
  it("gives a long pattern the smaller floating glyph and a short one the large", () => {
    expect(glyphSize("〜てしまう")).toBe("small");
    expect(glyphSize("〜がいる")).toBe("small");
    expect(glyphSize("〜を")).toBe("large");
    expect(glyphSize("が")).toBe("large");
    expect(glyphSize("から")).toBe("large");
  });

  it("waits at low tide on the start page, while loading and when Learn fails", async () => {
    await open(apiOf({ batch: vi.fn(async () => batchOf([gaItem])) }));
    expect(water()).toEqual(batchWater(0));
    expect(screen.queryByText(/Nothing new is left/)).toBeNull();
    cleanup();
    render(<LearnScreen api={apiOf({ state: vi.fn(async (): Promise<never> => Promise.reject(new Error("no session"))) })} />);
    await screen.findByRole("alert");
    expect(water()).toEqual(batchWater(0));
  });

  it("raises the sea one notch per lesson and holds high tide after the last", () => {
    expect(metShare(0, 5)).toBe(0);
    expect(metShare(2, 5)).toBeCloseTo(0.4);
    expect(metShare(5, 5)).toBe(1);
    expect(metShare(9, 5)).toBe(1);
    expect(metShare(0, 0)).toBe(0);
    expect(batchWater(0.4)).toEqual({ low: 0.34, high: 0.62, at: 0.4 });
    expect(HIGH_WATER).toEqual({ low: 0.34, high: 0.62, at: 1 });
  });

  it("floats the pattern on the surface as the lesson's heading, large for a short one and small for a long one", async () => {
    await open();
    await lessons();
    const glyph = screen.getByRole("heading", { name: "〜がいる" });
    expect(glyph.className).toContain("learn-glyph--small");
    expect(glyph.closest(".tide-surface")).not.toBeNull();
    press("Not yet");
    press("Next");
    expect(screen.getByRole("heading", { name: "〜を" }).className).toContain("learn-glyph--large");
  });

  it("keeps the same actions under water for the quiz and the hand-off to the text", async () => {
    await open(withText());
    await lessons();
    bothLessons();
    expect(screen.getByLabelText("Answer").closest(".tide-sky")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Check" }).closest(".tide-seabed")).not.toBeNull();
    await passQuiz();
    await screen.findByRole("heading", { name: "Reading" });
    expect(screen.getByRole("button", { name: "Skip reading" }).closest(".tide-seabed")).not.toBeNull();
  });
});
