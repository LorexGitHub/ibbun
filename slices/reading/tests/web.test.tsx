// why: these tests render React and need a DOM, @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { HomeContext } from "@ibbun/ui";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EpisodeLists, LookupView, MarkRequest, Run, TextView } from "../contract.ts";
import { EpisodeList } from "../web/EpisodeList.tsx";
import { piecesOf, wordsOf } from "../web/pieces.ts";
import { TextReader } from "../web/TextReader.tsx";

const scrollBy = vi.fn();
const patched = ["scrollBy", "scrollWidth", "clientWidth"] as const;
const originals = patched.map((key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key) ?? Object.getOwnPropertyDescriptor(Element.prototype, key)!] as const);

beforeEach(() => {
  scrollBy.mockClear();
  Object.defineProperty(HTMLElement.prototype, "scrollBy", { configurable: true, value: scrollBy });
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  for (const [key, descriptor] of originals) Object.defineProperty(HTMLElement.prototype, key, descriptor);
});

const WORD = "00000000-0000-7000-8000-00000000000a";
const OTHER = "00000000-0000-7000-8000-00000000000b";
const BATCH_POINT = "00000000-0000-7000-8000-00000000000c";
const EARLIER_POINT = "00000000-0000-7000-8000-00000000000d";
const PASSAGE = "00000000-0000-7000-8000-000000000064";
const BATCH_TEXT = "00000000-0000-7000-8000-000000000065";

const run = (text: string, extra: Partial<Run> = {}): Run => ({ text, reading: null, wordId: null, grammar: null, story: null, ...extra });
const text: TextView = {
  batchTextId: BATCH_TEXT,
  confidence: "medium",
  marks: [],
  passageId: PASSAGE,
  title: "朝ごはん",
  episode: { level: "N5", number: 2 },
  cards: [
    { id: BATCH_POINT as never, pattern: "を食べる" },
    { id: EARLIER_POINT as never, pattern: "ので" },
  ],
  credits: [{ text: "Tatoeba", href: "https://tatoeba.org" }],
  sentences: [
    {
      id: "00000000-0000-7000-8000-000000000002",
      runs: [
        run("パン"),
        run("を", { grammar: { id: BATCH_POINT as never, kind: "batch", occurrence: 0 } }),
        run("食べる", { reading: "たべる", wordId: WORD as never, grammar: { id: BATCH_POINT as never, kind: "batch", occurrence: 0 } }),
      ],
    },
    {
      id: "00000000-0000-7000-8000-000000000003",
      runs: [
        run("見る", { wordId: OTHER as never }),
        run("ので", { grammar: { id: EARLIER_POINT as never, kind: "earlier", occurrence: 0 } }),
        run("食べる", { reading: "たべる", wordId: WORD as never }),
      ],
    },
  ],
};

const wordLookup: LookupView = { kind: "word", label: "食べる", reading: "たべる", meanings: ["to eat", "to devour"], level: "N5" };
const grammarLookup = (met = true): LookupView => ({ kind: "grammar_point", id: BATCH_POINT as never, pattern: "〜を食べる", meaning: "eating something", formation: ["noun + を + verb", "をめしあがる"], met });

type Over = { value?: TextView; onLookup?: ReturnType<typeof vi.fn>; onRead?: () => Promise<unknown>; onDone?: () => void; onMark?: ((mark: MarkRequest) => Promise<void>) | null };
const read = ({ value = text, onLookup = vi.fn(async ({ kind }) => (kind === "word" ? wordLookup : grammarLookup())), onRead = vi.fn().mockResolvedValue(undefined), onDone = vi.fn(), onMark = vi.fn().mockResolvedValue(undefined) }: Over = {}) => ({
  onLookup,
  onRead,
  onDone,
  onMark,
  ...render(
    <MemoryRouter>
      <TextReader text={value} onLookup={onLookup as never} onMark={onMark} onRead={onRead} onDone={onDone} />
    </MemoryRouter>,
  ),
});
const sheet = () => screen.getByRole("region", { name: "朝ごはん" });
const inText = (name: string | RegExp) => within(sheet()).getByRole("button", { name });
const batchHit = () => sheet().querySelector<HTMLElement>('[data-grammar="batch"]')!;
const earlierHit = () => sheet().querySelector<HTMLElement>('[data-grammar="earlier"]')!;
const card = (name: "Word" | "Grammar Point" = "Grammar Point") => screen.queryByRole("region", { name });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const isOn = (name: string) => screen.getByRole("switch", { name }).getAttribute("aria-checked");
const flip = (name: string) => fireEvent.click(screen.getByRole("switch", { name }));
const pressed = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed");
const words = () => screen.queryByRole("region", { name: "Words" });
const escape = () => fireEvent.keyDown(document.body, { key: "Escape" });

describe("TextReader", () => {
  it("opens upright with furigana, and offers no grade, audio or translation", () => {
    const { container } = read();
    expect(within(screen.getByRole("group", { name: "Reader" })).getAllByRole("switch").map((b) => [b.textContent, b.getAttribute("aria-checked")])).toEqual([["Furigana", "true"], ["Set upright", "true"]]);
    expect(sheet().dataset.upright).toBe("true");
    expect(container.querySelector("audio")).toBeNull();
    expect(screen.queryByRole("button", { name: /again|good|easy|hard|check|submit|translat/i })).toBeNull();
  });

  it("turns sideways and back", () => {
    read();
    flip("Set upright");
    expect(sheet().dataset.upright).toBe("false");
    expect(isOn("Set upright")).toBe("false");
    flip("Set upright");
    expect(sheet().dataset.upright).toBe("true");
  });

  it("draws furigana only where the server sent a reading, and none once the switch is off", () => {
    const { container } = read();
    expect([...container.querySelectorAll("rt")].map((rt) => rt.textContent)).toEqual(["たべる", "たべる"]);
    flip("Furigana");
    expect(container.querySelectorAll("rt")).toHaveLength(0);
    flip("Furigana");
    expect(container.querySelectorAll("rt")).toHaveLength(2);
  });

  it("names the episode and level, and credits its sources", () => {
    read();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("朝ごはん");
    expect(screen.getByText("Episode 2, N5")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Tatoeba/ }).getAttribute("href")).toBe("https://tatoeba.org");
  });

  it("names an Unlevelled episode's level in words, and no episode for a plain Reading Passage", () => {
    read({ value: { ...text, episode: { level: "unlevelled", number: 1 } } });
    expect(screen.getByText("Episode 1, Unlevelled")).toBeTruthy();
    cleanup();
    read({ value: { ...text, episode: null } });
    expect(screen.queryByText(/Episode/)).toBeNull();
  });
});

const lighthouse = { reading: "とうだい", story: { reading: "とうだい", meaning: "lighthouse" } };
const story: TextView = {
  ...text,
  sentences: [
    {
      id: "00000000-0000-7000-8000-000000000002",
      runs: [
        run("陽翔", { reading: "はると", story: { reading: "はると", meaning: null } }),
        run("と"),
        run("エマ", { story: { reading: "えま", meaning: null } }),
        run("は"),
        run("灯台", lighthouse),
        run("と"),
        run("灯台", lighthouse),
        run("食べる", { reading: "たべる", wordId: WORD as never }),
        run("魔王", { reading: "まおう", story: { reading: "まおう", meaning: "demon king" } }),
      ],
    },
  ],
};
const storyList = () => screen.queryByRole("region", { name: "Words in this story" });

describe("TextReader with story words", () => {
  it("keeps the readings of names and theme words with furigana off", () => {
    read({ value: story });
    flip("Furigana");
    expect([...sheet().querySelectorAll("rt")].map((rt) => rt.textContent)).toEqual(["はると", "とうだい", "とうだい", "まおう"]);
  });

  it("lists each theme word once above the text, with reading and meaning, and no names", () => {
    read({ value: story });
    const items = within(storyList()!).getAllByRole("listitem");
    expect(items.map((li) => [...li.children].map((child) => child.textContent))).toEqual([["灯台", "とうだい", "lighthouse"], ["魔王", "まおう", "demon king"]]);
    expect(storyList()!.compareDocumentPosition(sheet()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows reading and meaning of a tapped theme word, without a Lookup", () => {
    const { onLookup } = read({ value: story });
    fireEvent.click(within(sheet()).getAllByRole("button", { name: /灯台/ })[0]!);
    expect(card("Word")!.textContent).toContain("とうだい");
    expect(card("Word")!.textContent).toContain("lighthouse");
    expect(onLookup).not.toHaveBeenCalled();
    escape();
    expect(card("Word")).toBeNull();
  });

  it("opens a name with the keyboard and calls it a name", () => {
    read({ value: story });
    fireEvent.keyDown(inText("エマ"), { key: "Enter" });
    expect(card("Word")!.textContent).toContain("えま");
    expect(within(card("Word")!).getByText("name")).toBeTruthy();
  });

  it("shows no story list for a text without story words", () => {
    read();
    expect(storyList()).toBeNull();
  });
});

describe("piecesOf", () => {
  const batch = (occurrence = 0) => ({ grammar: { id: BATCH_POINT as never, kind: "batch" as const, occurrence } });
  const texts = (runs: Run[]) => piecesOf(runs).map((p) => p.runs.map((r) => r.text));

  it("groups the runs of one Grammar Point into a single button, so a pattern is one tap target", () => {
    expect(piecesOf(text.sentences[0]!.runs).map((p) => [p.grammar?.id ?? null, p.runs.map((r) => r.text)])).toEqual([[null, ["パン"]], [BATCH_POINT, ["を", "食べる"]]]);
    expect(texts([run("a", batch()), run("b"), run("c", batch())])).toEqual([["a"], ["b"], ["c"]]);
    expect(texts([run("a", batch(0)), run("b", batch(1))])).toEqual([["a"], ["b"]]);
    expect(texts([run("a", batch()), run("b", { grammar: { id: EARLIER_POINT as never, kind: "earlier", occurrence: 0 } })])).toEqual([["a"], ["b"]]);
  });

  it("joins adjacent runs of one Grammar Point wherever they start, even as the first piece", () => {
    expect(texts([run("a", batch()), run("b", batch())])).toEqual([["a", "b"]]);
    expect(texts([run("x"), run("y"), run("a", batch()), run("b", batch())])).toEqual([["x"], ["y"], ["a", "b"]]);
  });
});

describe("a Grammar Point in the text", () => {
  it("is one button, told apart by its batch, and closed until it is tapped", () => {
    read();
    expect(batchHit().textContent).toBe("を食べる(たべる)");
    expect(batchHit().getAttribute("aria-expanded")).toBe("false");
    expect(batchHit().tabIndex).toBe(0);
    expect(earlierHit().textContent).toBe("ので");
    expect(card()).toBeNull();
  });

  it("opens its card: pattern, meaning, formation and the way to its page", async () => {
    const { onLookup } = read();
    fireEvent.click(batchHit());
    const open = within(card()!);
    expect(card()!.querySelector(".grab-card")!.textContent).toBe("を食べる");
    expect(open.getAllByText("…").length).toBeGreaterThan(0);
    expect(await open.findByText("eating something")).toBeTruthy();
    expect(open.queryByText("…")).toBeNull();
    expect(open.getByText("noun + を + verb / をめしあがる").lang).toBe("ja");
    expect(open.getByRole("link", { name: "Open Grammar Point" }).getAttribute("href")).toBe(`/browse/items/${BATCH_POINT}`);
    expect(open.queryByRole("link", { name: "Learn now" })).toBeNull();
    expect(batchHit().getAttribute("aria-expanded")).toBe("true");
    expect(earlierHit().getAttribute("aria-expanded")).toBe("false");
    expect(onLookup.mock.calls).toEqual([[{ kind: "grammar_point", targetId: BATCH_POINT, passageId: PASSAGE }]]);
    expect(screen.queryByRole("group", { name: "Reader" })).toBeNull();
  });

  it("offers Learn now only for a Grammar Point the Learner has not met, and no formation when there is none", async () => {
    read({ onLookup: vi.fn().mockResolvedValue({ ...grammarLookup(false), formation: [] }) });
    fireEvent.click(batchHit());
    expect((await screen.findByRole("link", { name: "Learn now" })).getAttribute("href")).toBe(`/learn?now=${BATCH_POINT}`);
    expect(card()!.querySelectorAll("p[lang=ja]")).toHaveLength(0);
  });

  it("shows the formation when there is only one", async () => {
    read({ onLookup: vi.fn().mockResolvedValue({ ...grammarLookup(), formation: ["noun + を + verb"] }) });
    fireEvent.click(batchHit());
    expect((await screen.findByText("noun + を + verb")).lang).toBe("ja");
  });

  it("opens on Enter and on Space, and on no other key", () => {
    read();
    for (const key of ["Enter", " "]) {
      expect(fireEvent.keyDown(batchHit(), { key })).toBe(false);
      expect(card()).toBeTruthy();
      press("Back to the cards");
      expect(card()).toBeNull();
    }
    expect(fireEvent.keyDown(batchHit(), { key: "a" })).toBe(true);
    expect(card()).toBeNull();
  });
});

describe("closing a card", () => {
  it("brings the switches back and leaves the keyboard on the part that was open", async () => {
    read();
    fireEvent.click(batchHit());
    const focus = vi.spyOn(batchHit(), "focus");
    press("Back to the cards");
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(card()).toBeNull();
    expect(screen.getByRole("group", { name: "Reader" })).toBeTruthy();
    expect(document.activeElement).toBe(batchHit());
  });

  it("happens on Escape, which reaches the session only when nothing is open", () => {
    const left = vi.fn();
    window.addEventListener("keydown", left);
    read();
    fireEvent.click(batchHit());
    fireEvent.keyDown(document.body, { key: "x" });
    expect(card()).toBeTruthy();
    left.mockClear();
    escape();
    expect(card()).toBeNull();
    expect(left).not.toHaveBeenCalled();
    escape();
    expect(left).toHaveBeenCalledTimes(1);
    window.removeEventListener("keydown", left);
  });

  it("stops listening for Escape exactly as it began", () => {
    const [add, remove] = [vi.spyOn(window, "addEventListener"), vi.spyOn(window, "removeEventListener")];
    const keys = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.filter(([type]) => type === "keydown");
    read();
    fireEvent.click(batchHit());
    expect(keys(add)).toEqual([["keydown", expect.any(Function), true]]);
    press("Back to the cards");
    expect(keys(remove)).toEqual(keys(add));
    add.mockRestore();
    remove.mockRestore();
  });
});

describe("Words", () => {
  it("makes a button of a Word outside any Grammar Point, and none of a run that is no Word", () => {
    read();
    expect(inText("見る").dataset.grammar).toBeUndefined();
    expect(within(sheet()).queryByRole("button", { name: /パン/ })).toBeNull();
  });

  it("shows the Word tapped with its reading, level and meanings, and marks that place alone", async () => {
    const { onLookup } = read();
    fireEvent.click(inText("見る"));
    expect(await within(card("Word")!).findByText("to eat; to devour")).toBeTruthy();
    expect(card("Word")!.querySelector(".reader-word")!.textContent).toBe("食べるたべるN5to eat; to devour");
    expect(within(card("Word")!).getByText("たべる").lang).toBe("ja");
    expect(onLookup).toHaveBeenCalledWith({ kind: "word", targetId: OTHER, passageId: PASSAGE });
    expect([...sheet().querySelectorAll('[aria-expanded="true"]')].map((el) => el.textContent)).toEqual(["見る"]);
  });

  it("leaves the reading out and says No level when the Word has neither", async () => {
    read({ onLookup: vi.fn().mockResolvedValue({ ...wordLookup, reading: null, level: null }) });
    fireEvent.click(inText("見る"));
    await screen.findByText("No level");
    expect(card("Word")!.querySelector(".reader-word")!.textContent).toBe("食べるNo levelto eat; to devour");
  });

  it("looks each one up once per open text", async () => {
    const { onLookup } = read();
    fireEvent.click(inText("見る"));
    await screen.findByText("to eat; to devour");
    press("Back to the cards");
    fireEvent.click(inText("見る"));
    await screen.findByText("to eat; to devour");
    expect(onLookup).toHaveBeenCalledTimes(1);
  });

  it("says so when it could not be looked up, and asks again on the next tap", async () => {
    read({ onLookup: vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(wordLookup) });
    fireEvent.click(inText("見る"));
    expect((await screen.findByRole("alert")).textContent).toBe("This did not load. Tap it again.");
    fireEvent.click(inText("見る"));
    expect(await screen.findByText("to eat; to devour")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["answers", "fails"])("keeps to the Word tapped last when an earlier one %s late", async (how) => {
    const settle: (() => void)[] = [];
    const late = new Promise<LookupView>((resolve, reject) => settle.push(() => (how === "answers" ? resolve({ ...wordLookup, meanings: ["late"] }) : reject(new Error("late")))));
    read({ onLookup: vi.fn(({ targetId }) => (targetId === OTHER ? late : Promise.resolve(wordLookup))) });
    fireEvent.click(inText("見る"));
    fireEvent.click(within(sheet()).getAllByRole("button", { name: /^食べる/ }).at(-1)!);
    await screen.findByText("to eat; to devour");
    await act(async () => settle[0]!());
    expect(screen.getByText("to eat; to devour")).toBeTruthy();
    expect(screen.queryByText("late")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("the cards in a text", () => {
  const cardsShown = () => screen.queryByRole("region", { name: "Cards in this story" });

  it("lie in the panel and lead to where each is used first", async () => {
    read();
    expect(within(cardsShown()!).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["を食べる", "ので"]);
    const focus = vi.spyOn(earlierHit(), "focus");
    fireEvent.click(within(cardsShown()!).getByRole("button", { name: "ので" }));
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(card()!.querySelector(".grab-card")!.textContent).toBe("ので");
    expect(earlierHit().getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(earlierHit());
    expect(scrollBy).toHaveBeenCalledTimes(1);
  });

  it("are named for a story, or for a text where there is no episode, and left out where there are none", () => {
    read({ value: { ...text, episode: null } });
    expect(screen.getByRole("heading", { level: 2, name: "Cards in this text" })).toBeTruthy();
    cleanup();
    read({ value: { ...text, cards: [] } });
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });

  it("leave out a card the text shows nowhere", () => {
    read({ value: { ...text, cards: [...text.cards, { id: WORD as never, pattern: "まで" }] } });
    expect(within(cardsShown()!).getAllByRole("button")).toHaveLength(2);
  });

  it("give way to the Words while those are listed", () => {
    read();
    expect(words()).toBeNull();
    press("Words in this text");
    expect(cardsShown()).toBeNull();
    expect(within(words()!).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["食べる(たべる)", "見る"]);
    expect(screen.queryByText("This text has no Words to look up.")).toBeNull();
    press("Back to the cards");
    expect(words()).toBeNull();
    expect(cardsShown()).toBeTruthy();
    flip("Furigana");
    press("Words in this text");
    expect(within(words()!).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["食べる", "見る"]);
    escape();
    expect(words()).toBeNull();
  });

  it("let a Word inside a pattern be looked up from the list", async () => {
    const { onLookup } = read();
    press("Words in this text");
    fireEvent.click(within(words()!).getByRole("button", { name: /食べる/ }));
    await screen.findByText("to eat; to devour");
    expect(onLookup).toHaveBeenCalledWith({ kind: "word", targetId: WORD, passageId: PASSAGE });
    expect(sheet().querySelector('[aria-expanded="true"]')).toBeNull();
    press("Back to the cards");
    expect(card("Word")).toBeNull();
  });

  it("say so when the text has no Words", () => {
    read({ value: { ...text, sentences: [{ id: "00000000-0000-7000-8000-000000000004", runs: [run("パン")] }] } });
    press("Words in this text");
    expect(within(words()!).getByText("This text has no Words to look up.")).toBeTruthy();
  });

  it("list each Word once in reading order, never a run that is no Word", () => {
    expect(wordsOf(text).map((w) => [w.text, w.wordId])).toEqual([["食べる", WORD], ["見る", OTHER]]);
  });
});

describe("the Confidence mark", () => {
  const mark = () => document.querySelector("[data-confidence]")!;

  it.each([["high", "確認済み"], ["medium", "修正済み"], ["low", "要注意"]] as const)("says a %s text is %s, in words", (confidence, label) => {
    read({ value: { ...text, confidence } });
    expect(mark().getAttribute("data-confidence")).toBe(confidence);
    expect(within(mark() as HTMLElement).getByText(label).lang).toBe("ja");
  });

  it("differs in shape, not only colour: filled, half, hollow", () => {
    const shapes = (["high", "medium", "low"] as const).map((confidence) => {
      read({ value: { ...text, confidence } });
      const svg = mark().querySelector("svg")!.innerHTML;
      cleanup();
      return svg;
    });
    expect(shapes[0]).toContain('fill="currentColor"');
    expect(shapes[1]).toContain("path");
    expect(shapes[2]).not.toContain('fill="currentColor"');
  });

  it("is left out for a text approved before ADR 0026", () => {
    read({ value: { ...text, confidence: null } });
    expect(mark()).toBeNull();
  });
});

describe("Comprehension Marks", () => {
  const open = () => fireEvent.click(batchHit());

  it("asks whether it was understood here and saves the answer pressed", async () => {
    const { onMark } = read();
    open();
    expect(screen.getByRole("group", { name: "Did you understand it here?" })).toBeTruthy();
    expect([pressed("Understood"), pressed("Not understood")]).toEqual(["false", "false"]);
    press("Understood");
    await waitFor(() => expect(batchHit().getAttribute("data-mark")).toBe("understood"));
    expect(onMark).toHaveBeenCalledWith({ grammarPointId: BATCH_POINT, occurrence: 0, mark: "understood" });
    expect([pressed("Understood"), pressed("Not understood")]).toEqual(["true", "false"]);
    press("Not understood");
    await waitFor(() => expect(batchHit().getAttribute("data-mark")).toBe("not_understood"));
    expect(onMark).toHaveBeenLastCalledWith({ grammarPointId: BATCH_POINT, occurrence: 0, mark: "not_understood" });
    expect(earlierHit().getAttribute("data-mark")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("starts from the marks already saved", () => {
    read({ value: { ...text, marks: [{ grammarPointId: BATCH_POINT as never, occurrence: 0, mark: "not_understood" }] } });
    expect(batchHit().getAttribute("data-mark")).toBe("not_understood");
    open();
    expect(pressed("Not understood")).toBe("true");
  });

  it("keeps the old tint and says so when the mark could not be saved, until it is tried again or another card opens", async () => {
    read({ onMark: vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(undefined).mockRejectedValue(new Error("down")) });
    open();
    press("Understood");
    expect((await screen.findByRole("alert")).textContent).toBe("That could not be saved.");
    expect(batchHit().getAttribute("data-mark")).toBeNull();
    press("Understood");
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(batchHit().getAttribute("data-mark")).toBe("understood"));
    press("Not understood");
    await screen.findByRole("alert");
    fireEvent.click(earlierHit());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks nothing where the text has no Batch Text to mark", async () => {
    read({ value: { ...text, batchTextId: null }, onMark: null });
    open();
    await screen.findByRole("link", { name: "Open Grammar Point" });
    expect(screen.queryByRole("button", { name: "Understood" })).toBeNull();
  });
});

describe("Done", () => {
  it("is the one way to end a text: it saves that it was read, then leaves", async () => {
    let saved = () => {};
    const { onRead, onDone } = read({ onRead: vi.fn(() => new Promise<void>((resolve) => (saved = resolve))) });
    expect(onRead).not.toHaveBeenCalled();
    press("Done");
    expect(onRead).toHaveBeenCalledTimes(1);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Done" }).disabled).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
    await act(async () => saved());
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("stays on the text and says so when that could not be saved, and saves it on the next Done", async () => {
    const { onRead, onDone } = read({ onRead: vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(undefined) });
    press("Done");
    expect((await screen.findByRole("alert")).textContent).toBe("That you read this could not be saved. Tap Done again.");
    expect(onDone).not.toHaveBeenCalled();
    press("Done");
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onRead).toHaveBeenCalledTimes(2);
  });

  it("stays beside an open card", () => {
    read();
    fireEvent.click(batchHit());
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
  });
});

describe("EpisodeList", () => {
  const U1 = "00000000-0000-7000-8000-0000000000a1";
  const U2 = "00000000-0000-7000-8000-0000000000a2";
  const B1 = "00000000-0000-7000-8000-0000000000b1";
  const B2 = "00000000-0000-7000-8000-0000000000b2";
  const B3 = "00000000-0000-7000-8000-0000000000b3";
  const at = "2026-02-01T10:00:00Z";
  const lists: EpisodeLists = {
    stories: "on",
    samples: [],
    texts: [
      { id: B1, episode: 1, title: "朝ごはん", at, level: "N5", opening: "パンを食べました。", read: true },
      { id: B2, episode: 2, title: "旅", at, level: "unlevelled", opening: "海へ行きました。", read: true },
      { id: U1, episode: 3, title: "公園", at, level: "N5", opening: "公園で友だちを待ちました。", read: false },
      { id: U2, episode: 4, title: "雨", at, level: "N4", opening: "雨が降りました。", read: false },
    ],
  };
  const none: EpisodeLists = { texts: [], stories: "on", samples: [] };
  const waiting = vi.fn();
  beforeEach(() => waiting.mockClear());
  const show = (value: EpisodeLists, level?: "N5" | "N4") =>
    render(
      <HomeContext value={{ resting: false, beside: null, begin: () => {}, waiting }}>
        <MemoryRouter>
          <EpisodeList lists={value} level={level} />
        </MemoryRouter>
      </HomeContext>,
    );

  const shown = () => within(screen.getByRole("list", { name: "Stories" })).getAllByRole("button").map((b) => b.textContent);
  const pick = (name: string | RegExp) => fireEvent.click(screen.getByRole("radio", { name }));
  const preview = () => screen.getByRole("region", { name: "Preview" });

  it("shows the Unread stories first, each as a card with its number behind it", () => {
    show(lists);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Stories written from your cards");
    expect(shown()).toEqual(["公園Episode 3, N5", "雨Episode 4, N4"]);
    expect(screen.getByRole("button", { name: "公園 Episode 3, N5" }).dataset.episode).toBe("3");
  });

  it("filters by Unread or Read and by level, and counts both at that level", () => {
    show(lists);
    expect(screen.getAllByRole("radio").map((r) => r.parentElement!.textContent)).toEqual(["Unread 2", "Read 2", "All", "N5", "N4", "Unlevelled"]);
    pick("Read 2");
    expect(shown()).toEqual(["朝ごはんEpisode 1, N5", "旅Episode 2, Unlevelled"]);
    pick("N5");
    expect(shown()).toEqual(["朝ごはんEpisode 1, N5"]);
    pick("Unread 1");
    expect(shown()).toEqual(["公園Episode 3, N5"]);
  });

  it("says so when a filter leaves no story", () => {
    show(lists);
    pick("Unlevelled");
    expect(screen.getByRole("status").textContent).toBe("No unread stories here.");
    pick("N4");
    pick("Read 0");
    expect(screen.getByRole("status").textContent).toBe("No read stories here.");
  });

  it("previews the first card, then the one that is selected, and opens it from the button", () => {
    show(lists);
    expect(within(preview()).getByText("公園で友だちを待ちました。").lang).toBe("ja");
    fireEvent.click(screen.getByRole("button", { name: /雨/ }));
    expect(screen.getByRole("button", { name: /雨/ }).getAttribute("aria-pressed")).toBe("true");
    expect(within(preview()).getByRole("heading").textContent).toBe("雨");
    expect(within(preview()).getByText("雨が降りました。")).toBeTruthy();
    expect(within(preview()).getByRole("link", { name: "Read the story" }).getAttribute("href")).toBe(`/reading/texts/${U2}`);
    pick("N5");
    expect(within(preview()).getByRole("heading").textContent).toBe("公園");
  });

  it("opens at the level of the address, and on the read stories when none there is Unread", () => {
    show(lists, "N4");
    expect(shown()).toEqual(["雨Episode 4, N4"]);
    cleanup();
    show({ ...lists, texts: lists.texts.filter(({ read }) => read) });
    expect(shown()).toEqual(["朝ごはんEpisode 1, N5", "旅Episode 2, Unlevelled"]);
  });

  it("reports how many wait to the rail, whatever the level", () => {
    show(lists, "N4");
    expect(waiting.mock.calls).toEqual([[{ "/reading": 2 }]]);
  });

  it("links to the Practice Texts, with stories or without", () => {
    show(lists);
    expect(screen.getByRole("link", { name: "Practice Texts" }).getAttribute("href")).toBe("/reading/practice");
    cleanup();
    show(none);
    expect(screen.getByRole("link", { name: "Practice Texts" }).getAttribute("href")).toBe("/reading/practice");
  });

  it("says why there are no stories yet and opens Learn, where the first one comes from", () => {
    show(none);
    expect(screen.getByRole("heading", { name: "No stories yet" })).toBeTruthy();
    expect(screen.getByText("Finish a few Learn batches and your first one arrives.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Learn a batch" }).getAttribute("href")).toBe("/learn");
  });

  it.each([
    ["account", /need an account/],
    ["off", /in this showcase/],
  ] as const)("promises no story when stories are %s", (stories, notice) => {
    show({ ...none, stories });
    expect(screen.getByText(notice)).toBeTruthy();
    expect(screen.queryByText(/arrives/)).toBeNull();
  });

  it("shows a guest the sample stories as samples, and still says what their own need", () => {
    show({ ...none, stories: "account", samples: [{ id: U1, title: "ねこの手紙", level: "N5" }, { id: U2, title: "雨の日のかさ", level: "N5" }] });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Stories");
    const samples = screen.getByRole("region", { name: "Sample stories" });
    expect(within(samples).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["ねこの手紙Sample story, N5", `/reading/passages/${U1}`],
      ["雨の日のかさSample story, N5", `/reading/passages/${U2}`],
    ]);
    expect(within(samples).getByRole("link", { name: "ねこの手紙 Sample story, N5" })).toBeTruthy();
    expect(screen.getByText("Stories written from your cards need an account.")).toBeTruthy();
    expect(screen.queryByText(/No stories yet|written from your cards$/)).toBeNull();
    expect(waiting.mock.calls).toEqual([[{ "/reading": 0 }]]);
  });

  it("leaves the samples out at a level that is not theirs", () => {
    const samples: EpisodeLists["samples"] = [{ id: U1, title: "ねこの手紙", level: "N5" }];
    show({ ...none, samples }, "N5");
    expect(screen.getByRole("region", { name: "Sample stories" })).toBeTruthy();
    cleanup();
    show({ ...none, samples }, "N4");
    expect(screen.queryByRole("region", { name: "Sample stories" })).toBeNull();
    expect(screen.getByText("No stories yet")).toBeTruthy();
  });

  it("shows the sample list for a single sample, and names the page after the Learner's cards without one", () => {
    show({ ...none, stories: "account", samples: [{ id: U1, title: "ねこの手紙", level: "N5" }] });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Stories");
    expect(within(screen.getByRole("region", { name: "Sample stories" })).getAllByRole("link")).toHaveLength(1);
    cleanup();
    show({ ...none, stories: "account" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Stories written from your cards");
    expect(screen.queryByRole("region", { name: "Sample stories" })).toBeNull();
  });

  it("offers no way to Learn once there are stories", () => {
    show(lists);
    expect(screen.queryByRole("link", { name: "Learn a batch" })).toBeNull();
    expect(screen.queryByText(/No stories yet/)).toBeNull();
  });
});
