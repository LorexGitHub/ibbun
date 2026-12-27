// why: @vitest-environment happy-dom renders React
import { act, cleanup, fireEvent, render as draw, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudyItemId } from "@ibbun/shared";
import type { DueResponse, ReviewPrompt, SubmitRequest, SubmitResponse } from "../contract.ts";
import { ReviewCard } from "./ReviewCard.tsx";
import { loadDue, ReviewsScreen, submitAnswer } from "./ReviewsScreen.tsx";
import { notAnswers, shownByDefault } from "./check.ts";
import { parsed } from "../parse.ts";

const render = (screen: ReactNode) => draw(screen, { wrapper: MemoryRouter });

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const answer = (id: string, written: string, extra: object = {}) => ({ id, written, reading: null, message: null, ...extra });

const cloze: ReviewPrompt = {
  studyItemId: parsed(StudyItemId, "00000000-0000-4000-8000-000000000001"),
  exampleId: "ex-1",
  sentence: { before: "私は", target: "水", after: "を飲む。" },
  answer: "type",
  cards: [{ studyItemId: parsed(StudyItemId, "00000000-0000-4000-8000-000000000001"), pattern: "を", meaning: "marks the object" }],
  translationEn: "I drink water.",
  japaneseExplanation: "のむことができる、色のないもの。",
  hint: "a liquid",
  facets: [
    {
      facet: "cloze",
      answerData: {
        facet: "japanese",
        accepted: [answer("a1", "水", { reading: "みず" })],
        alternates: [answer("alt", "お水", { message: "that works, but we want the plain form" })],
        knownWrong: [answer("kw", "火", { message: "That is fire." })],
      },
    },
  ],
};

const PASS: SubmitResponse = { passed: true, facets: [{ facet: "cloze", outcome: "pass" }] };
const prefs = (over: Partial<DueResponse["preferences"]> = {}): DueResponse["preferences"] => ({ convertRomaji: true, explanations: "english", ...over });

const mount = (prompt = cloze, preferences = prefs(), result: SubmitResponse = PASS) => {
  const submit = vi.fn(async (_: Omit<SubmitRequest, "kind">) => result);
  const onDone = vi.fn();
  render(<ReviewCard prompt={prompt} preferences={preferences} submit={submit} onDone={onDone} />);
  return { submit, onDone };
};
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const lastRequest = (submit: ReturnType<typeof mount>["submit"]) => submit.mock.calls.at(-1)![0];

describe("a cloze Review", () => {
  it("blanks the target and shows the translation but not the Japanese Explanation by default", () => {
    mount();
    expect(screen.getByLabelText("blank")).toBeTruthy();
    expect(screen.queryByText("水")).toBeNull();
    expect(screen.getByText("I drink water.")).toBeTruthy();
    expect(screen.queryByText(/のむことができる/)).toBeNull();
  });

  it("submits the typed answer with the time to answer, then offers Next", async () => {
    const { submit, onDone } = mount();
    type("Answer", "みず");
    press("Check");
    await waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect(lastRequest(submit)).toMatchObject({ exampleId: "ex-1", revealed: false, hintsOpened: [], facets: [{ facet: "cloze", input: "みず", attempts: [] }] });
    expect(typeof lastRequest(submit).timeToAnswerMs).toBe("number");
    expect((await screen.findByRole("status")).textContent).toContain("Right.");
    press("Next");
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
  });

  it("converts romaji to kana as it is typed when the preference is on", async () => {
    mount();
    type("Answer", "mizu");
    expect((screen.getByLabelText("Answer") as HTMLInputElement).value).toBe("みず");
  });

  it("leaves typed Latin letters alone when the preference is off, and refuses them", async () => {
    const { submit } = mount(cloze, prefs({ convertRomaji: false }));
    type("Answer", "mizu");
    expect((screen.getByLabelText("Answer") as HTMLInputElement).value).toBe("mizu");
    press("Check");
    expect((await screen.findByRole("alert")).textContent).toBe("switch to Japanese input");
    expect(submit).not.toHaveBeenCalled();
  });

  it("keeps a try that matches an alternate as an attempt, never graded, clears the field, and leaves an empty try out of the attempts", async () => {
    const { submit } = mount();
    press("Check");
    expect((await screen.findByRole("alert")).textContent).toBe("type an answer first");
    type("Answer", "お水");
    press("Check");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("that works, but we want the plain form"));
    expect(submit).not.toHaveBeenCalled();
    expect((screen.getByLabelText("Answer") as HTMLInputElement).value).toBe("");
    type("Answer", "みず");
    press("Check");
    await waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect(lastRequest(submit).facets[0]!.attempts).toEqual(["お水"]);
  });

  it("has no Undo once answered: the field goes and only Next is left", async () => {
    mount();
    type("Answer", "みず");
    press("Check");
    await screen.findByRole("status");
    expect(screen.queryByLabelText("Answer")).toBeNull();
    expect(screen.queryByRole("button", { name: /check|undo|show answer/i })).toBeNull();
  });

  it("records which hints were opened, and the hint text appears only when opened", async () => {
    const { submit } = mount();
    expect(screen.queryByText("a liquid")).toBeNull();
    press("Hint");
    press("Explanation");
    expect(screen.getByText("a liquid")).toBeTruthy();
    expect(screen.getByText(/のむことができる/)).toBeTruthy();
    type("Answer", "みず");
    press("Check");
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(lastRequest(submit).hintsOpened).toEqual(["hint", "explanation"]);
  });

  it("says how the facet went, with the message when there is one", async () => {
    mount();
    type("Answer", "みず");
    press("Check");
    expect((await screen.findByRole("status")).textContent).toBe("Right.を marks the object");
    cleanup();
    mount(cloze, prefs(), { passed: false, facets: [{ facet: "cloze", outcome: "fail", message: "close, but no" }] });
    type("Answer", "みず");
    press("Check");
    expect((await screen.findByRole("status")).textContent).toBe("It was を.close, but noYou typed みずを marks the object");
  });

  it("marks the language of the lines under the Sentence", () => {
    mount(cloze, prefs({ explanations: "both" }));
    expect(screen.getByText("I drink water.").lang).toBe("en");
    expect(screen.getByText(/のむことができる/).lang).toBe("ja");
  });

  it("locks Check and Show answer while the answer is on its way", async () => {
    let release!: (result: SubmitResponse) => void;
    const submit = vi.fn(() => new Promise<SubmitResponse>((resolve) => (release = resolve)));
    render(<ReviewCard prompt={cloze} preferences={prefs()} submit={submit} onDone={() => undefined} />);
    expect((screen.getByRole("button", { name: "Check" }) as HTMLButtonElement).disabled).toBe(false);
    type("Answer", "みず");
    press("Check");
    await waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect((screen.getByRole("button", { name: "Check" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Show answer" }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => release(PASS));
    await screen.findByRole("status");
  });

  it("measures the time to answer from when the card opened", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(1_000);
      const { submit } = mount();
      vi.setSystemTime(1_750);
      type("Answer", "みず");
      press("Check");
      await waitFor(() => expect(submit).toHaveBeenCalledOnce());
      expect(lastRequest(submit).timeToAnswerMs).toBe(750);
    } finally {
      vi.useRealTimers();
    }
  });

  it("Show answer submits as revealed and shows the accepted answer", async () => {
    const { submit } = mount(cloze, prefs(), { passed: false, facets: [{ facet: "cloze", outcome: "fail" }] });
    press("Show answer");
    await waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect(lastRequest(submit)).toMatchObject({ revealed: true });
    await screen.findByRole("status");
    expect(screen.getByText("水").getAttribute("data-verdict")).toBe("miss");
    expect(screen.getByRole("status").textContent).not.toContain("水");
  });

  it("turns the gap into the answer in place once answered right", async () => {
    mount();
    type("Answer", "みず");
    press("Check");
    await screen.findByRole("status");
    expect(screen.getByText("水").getAttribute("data-verdict")).toBe("right");
    expect(screen.queryByLabelText("blank")).toBeNull();
  });

  it("gives the meaning under the sentence once answered, whatever the toggles say", async () => {
    mount(cloze, prefs({ explanations: "japanese" }));
    expect(screen.queryByText("I drink water.")).toBeNull();
    type("Answer", "みず");
    press("Check");
    await screen.findByRole("status");
    expect(screen.getAllByText("I drink water.")).toHaveLength(1);
    expect(screen.getAllByText(/のむことができる/)).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Explanation" })).toBeNull();
  });

  it("offers the Explanation after the answer, and it goes once opened", async () => {
    mount();
    type("Answer", "みず");
    press("Check");
    await screen.findByRole("status");
    expect(screen.queryByText(/のむことができる/)).toBeNull();
    press("Explanation");
    expect(screen.getAllByText(/のむことができる/)).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Explanation" })).toBeNull();
  });

  it("offers no Explanation when the Example has none", async () => {
    mount({ ...cloze, japaneseExplanation: null });
    type("Answer", "みず");
    press("Check");
    await screen.findByRole("status");
    expect(screen.queryByRole("button", { name: "Explanation" })).toBeNull();
  });

  it("shows the Japanese Explanation by default when only that toggle is on, and offers the translation", () => {
    mount(cloze, prefs({ explanations: "japanese" }));
    expect(screen.getByText(/のむことができる/)).toBeTruthy();
    expect(screen.queryByText("I drink water.")).toBeNull();
    expect(screen.getByRole("button", { name: "Translation" })).toBeTruthy();
  });
});

describe("a Grammar Point with no Japanese Explanation", () => {
  it("shows the translation although only the Japanese Explanation is on, and offers no Explanation", () => {
    mount({ ...cloze, japaneseExplanation: null }, prefs({ explanations: "japanese" }));
    expect(screen.getByText("I drink water.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Translation" })).toBeNull();
  });

  it("offers no Explanation before the answer", () => {
    mount({ ...cloze, japaneseExplanation: null });
    expect(screen.queryByRole("button", { name: "Explanation" })).toBeNull();
  });
});

describe("check helpers", () => {
  it("maps the explanation toggle to what the prompt shows", () => {
    expect(shownByDefault("english", "説明")).toEqual({ translation: true, explanation: false });
    expect(shownByDefault("japanese", "説明")).toEqual({ translation: false, explanation: true });
    expect(shownByDefault("japanese", null)).toEqual({ translation: true, explanation: true });
    expect(shownByDefault("both", "説明")).toEqual({ translation: true, explanation: true });
  });

  it("explains leftover Latin letters differently when conversion is on", () => {
    const [facet] = cloze.facets;
    expect(notAnswers([facet!], { cloze: "mizu" }, true)[0]!.note).toBe("finish the kana first");
    expect(notAnswers([facet!], { cloze: "みず" }, true)).toEqual([]);
  });
});

describe("Reviews opened for one level", () => {
  afterEach(() => history.replaceState(null, "", "/"));
  const due = (reviews: ReviewPrompt[]): DueResponse => ({ preferences: prefs(), reviews });

  it("asks for that level's Reviews, and starts again from the top when the level changes", async () => {
    history.replaceState(null, "", "/reviews?level=n3");
    const load = vi.fn(async () => due([]));
    render(<ReviewsScreen load={load} ghosts={async () => due([])} />);
    expect(await screen.findByText(/Nothing is due/)).toBeTruthy();
    expect(load).toHaveBeenCalledWith("N3");

    load.mockImplementation(async () => due([cloze]));
    act(() => {
      history.replaceState(null, "", "/reviews");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(await screen.findByRole("textbox")).toBeTruthy();
    expect(load).toHaveBeenLastCalledWith(undefined);
    expect(screen.queryByText(/Nothing is due/)).toBeNull();
  });
});

describe("talking to the API", () => {
  const reply = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
  afterEach(() => vi.unstubAllGlobals());

  it("loads the due Reviews from /api/reviews/due", async () => {
    reply({ preferences: prefs(), reviews: [cloze] });
    expect((await loadDue()).reviews).toHaveLength(1);
    expect(vi.mocked(fetch).mock.calls[0]![0]).toBe("/api/reviews/due");
    await loadDue("N3");
    expect(vi.mocked(fetch).mock.calls[1]![0]).toBe("/api/reviews/due?level=N3");
  });

  it("posts an answer as JSON and reads the result", async () => {
    reply(PASS);
    const request: SubmitRequest = { kind: "srs", studyItemId: cloze.studyItemId, exampleId: "ex-1", facets: [{ facet: "cloze", input: "みず", attempts: [] }], hintsOpened: [], revealed: false };
    expect(await submitAnswer(request)).toEqual(PASS);
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toBe("/api/reviews/answer");
    expect(init).toMatchObject({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request) });
  });

  it("fails with the API's message, or the status text when it sends none", async () => {
    reply({ message: "log in first" }, 401);
    await expect(loadDue()).rejects.toThrow("log in first");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500, statusText: "Server Error" })));
    await expect(loadDue()).rejects.toThrow("Server Error");
  });
});

describe("the reviews screen", () => {
  const due = (reviews: ReviewPrompt[]): DueResponse => ({ preferences: prefs(), reviews });

  it("says so when nothing is due", async () => {
    render(<ReviewsScreen load={async () => due([])} ghosts={async () => due([])} />);
    expect(await screen.findByRole("heading", { name: "Nothing is due" })).toBeTruthy();
  });

  it("goes from the last Review to the end of the session without asking for Listening Clips", async () => {
    const fetched = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetched);
    render(<ReviewsScreen load={async () => due([cloze])} submit={async () => PASS} ghosts={async () => due([])} />);
    await screen.findByText("1");
    type("Answer", "みず");
    press("Check");
    await screen.findByRole("status");
    press("Next");
    expect(await screen.findByRole("heading", { name: "Reviews done" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Listening" })).toBeNull();
    expect(fetched).not.toHaveBeenCalledWith(expect.stringContaining("listening"), expect.anything());
  });

  it("walks through the due Reviews one by one", async () => {
    render(<ReviewsScreen load={async () => due([cloze, { ...cloze, exampleId: "ex-2" }])} submit={async () => PASS} ghosts={async () => due([])} />);
    expect(await screen.findByText("2")).toBeTruthy();
    type("Answer", "みず");
    press("Check");
    await screen.findByRole("status");
    press("Next");
    expect(await screen.findByText("1")).toBeTruthy();
  });

  it("names the session with a heading even though the header shows its name", async () => {
    render(<ReviewsScreen load={async () => due([cloze])} ghosts={async () => due([])} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Reviews" })).toBeTruthy();
  });

  it("shows why it could not load", async () => {
    render(<ReviewsScreen load={async () => Promise.reject(new Error("log in first"))} />);
    expect((await screen.findByRole("alert")).textContent).toBe("log in first");
  });
});

describe("Reviews by keyboard", () => {
  const key = (k: string, on: Element = document.body) => fireEvent.keyDown(on, { key: k });
  const markOn = (name: string) => screen.getByRole("button", { name }).querySelector("kbd")?.textContent;

  it("puts the cursor in the answer, checks on Enter, and moves on with Enter", async () => {
    const { submit, onDone } = mount();
    const field = screen.getByLabelText("Answer");
    expect(document.activeElement).toBe(field);
    expect(markOn("Check")).toBe("↵");
    expect(markOn("Show answer")).toBeUndefined();

    type("Answer", "みず");
    key("Enter", field);
    await screen.findByRole("status");
    expect(submit).toHaveBeenCalledOnce();
    expect(markOn("Next")).toBe("↵");
    key("Enter");
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(PASS));
  });

  it("leaves Enter on Hint to Hint, and a digit in the answer to the answer", () => {
    const { submit } = mount();
    expect(key("Enter", screen.getByRole("button", { name: "Hint" }))).toBe(true);
    expect(key("1", screen.getByLabelText("Answer"))).toBe(true);
    expect(submit).not.toHaveBeenCalled();
  });
});

