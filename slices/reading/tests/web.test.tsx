// why: these tests render React and need a DOM, @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Screen, STILL, useWater } from "@ibbun/ui";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EpisodeLists, LookupView, MarkRequest, Run, TextView } from "../contract.ts";
import { EpisodeList } from "../web/EpisodeList.tsx";
import { DRY_ROOM } from "../web/tide.ts";
import { piecesOf, TextReader, wordsOf, type Finish } from "../web/TextReader.tsx";

vi.mock("@ibbun/ui", async (original) => {
  const ui = await original<typeof import("@ibbun/ui")>();
  return { ...ui, Screen: vi.fn(ui.Screen), useWater: vi.fn(ui.useWater) };
});

const rect = Element.prototype.getBoundingClientRect;
const metrics = Object.fromEntries(["scrollHeight", "clientHeight", "scrollBy"].map((key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key) ?? Object.getOwnPropertyDescriptor(Element.prototype, key)!]));
afterEach(() => {
  cleanup();
  Element.prototype.getBoundingClientRect = rect;
  for (const [key, descriptor] of Object.entries(metrics)) Object.defineProperty(HTMLElement.prototype, key, descriptor);
  vi.mocked(Screen).mockClear();
  vi.mocked(useWater).mockClear();
});

const scrolling = ({ height, visible }: { height: number; visible: number }) => {
  const scrollBy = vi.fn();
  for (const [key, value] of Object.entries({ scrollHeight: height, clientHeight: visible })) Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
  Object.defineProperty(HTMLElement.prototype, "scrollBy", { configurable: true, value: scrollBy });
  return { scrollBy };
};
const scrollTo = (top: number) => {
  const el = document.querySelector(".reader-scroll")!;
  Object.defineProperty(el, "scrollTop", { configurable: true, value: top });
  fireEvent.scroll(el);
};

const WORD = "00000000-0000-7000-8000-00000000000a";
const OTHER = "00000000-0000-7000-8000-00000000000b";
const BATCH_POINT = "00000000-0000-7000-8000-00000000000c";
const EARLIER_POINT = "00000000-0000-7000-8000-00000000000d";
const PASSAGE = "00000000-0000-7000-8000-000000000064";
const BATCH_TEXT = "00000000-0000-7000-8000-000000000065";

const run = (text: string, extra: Partial<Run> = {}): Run => ({ text, reading: null, wordId: null, grammar: null, ...extra });
const text: TextView = {
  batchTextId: BATCH_TEXT,
  confidence: "medium",
  marks: [],
  passageId: PASSAGE,
  title: "朝ごはん",
  episode: { level: "N5", number: 2 },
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
const grammarLookup = (met: boolean): LookupView => ({ kind: "grammar_point", id: BATCH_POINT as never, pattern: "〜を食べる", meaning: "eating something", formation: ["noun + を + verb"], met });

const finishing = (next: string | null = null): Finish => ({ read: vi.fn().mockResolvedValue(next), back: { to: "/", label: "Back to Today" } });
const read = (value: TextView = text, onLookup = vi.fn().mockResolvedValue(wordLookup), finish = finishing(), onMark: ((mark: MarkRequest) => Promise<void>) | null = vi.fn().mockResolvedValue(undefined)) => ({
  onLookup,
  finish,
  onMark,
  ...render(
    <MemoryRouter>
      <TextReader text={value} onLookup={onLookup} onMark={onMark} finish={finish} />
    </MemoryRouter>,
  ),
});
const grammarHit = (container: HTMLElement) => container.querySelector<HTMLButtonElement>("button.grammar-batch")!;
const popover = (name: string) => screen.findByRole(name === "Word" ? "tooltip" : "dialog", { name });
const flip = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const pressed = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed");
const wordList = () => screen.queryByRole("complementary", { name: "Words" });

describe("TextReader", () => {
  it("opens with furigana on and the word list hidden, and offers no grade or audio", () => {
    const { container } = read();
    expect(within(screen.getByRole("group", { name: "Reader" })).getAllByRole("button").map((b) => b.textContent)).toEqual(["Furigana", "Words"]);
    expect([pressed("Furigana"), pressed("Words")]).toEqual(["true", "false"]);
    expect(wordList()).toBeNull();
    expect(container.querySelector("audio, [aria-label*='Play' i], [aria-label*='Audio' i]")).toBeNull();
    expect(screen.queryByRole("button", { name: /again|good|easy|hard|check|submit/i })).toBeNull();
  });

  it("draws furigana only where the server sent a reading, and none once the switch is off", () => {
    const { container } = read();
    expect([...container.querySelectorAll("rt")].map((rt) => rt.textContent)).toEqual(["たべる", "たべる"]);
    flip("Furigana");
    expect(container.querySelectorAll("rt")).toHaveLength(0);
    expect(pressed("Furigana")).toBe("false");
    flip("Furigana");
    expect(container.querySelectorAll("rt")).toHaveLength(2);
  });

  it("has no tap-to-translate and no legend", () => {
    const { container } = read();
    expect(screen.queryByRole("button", { name: /translat/i })).toBeNull();
    expect(container.querySelector(".legend, [aria-label*='legend' i]")).toBeNull();
    expect(screen.queryByText("I eat bread.")).toBeNull();
  });

  describe("Grammar Points", () => {
    it("groups the runs of one Grammar Point into a single button, so a pattern is one tap target", () => {
      expect(piecesOf(text.sentences[0]!.runs).map((p) => [p.grammar?.id ?? null, p.runs.map((r) => r.text)])).toEqual([
        [null, ["パン"]],
        [BATCH_POINT, ["を", "食べる"]],
      ]);
      expect(piecesOf([run("a", { grammar: { id: BATCH_POINT as never, kind: "batch", occurrence: 0 } }), run("b"), run("c", { grammar: { id: BATCH_POINT as never, kind: "batch", occurrence: 0 } })]).map((p) => p.runs.length)).toEqual([1, 1, 1]);
      expect(piecesOf([run("a", { grammar: { id: BATCH_POINT as never, kind: "batch", occurrence: 0 } }), run("b", { grammar: { id: BATCH_POINT as never, kind: "batch", occurrence: 1 } })]).map((p) => p.runs.length)).toEqual([1, 1]);
    });

    it("joins adjacent runs of one Grammar Point wherever they start, even as the first piece", () => {
      const batch = { grammar: { id: BATCH_POINT as never, kind: "batch" as const, occurrence: 0 } };
      const texts = (runs: Run[]) => piecesOf(runs).map((p) => p.runs.map((r) => r.text));
      expect(texts([run("a", batch), run("b", batch)])).toEqual([["a", "b"]]);
      expect(texts([run("x"), run("y"), run("a", batch), run("b", batch)])).toEqual([["x"], ["y"], ["a", "b"]]);
    });

    it("leaves out the formation line when the Grammar Point has none", async () => {
      const { container } = read(text, vi.fn().mockResolvedValue({ ...grammarLookup(true), formation: [] }));
      fireEvent.focus(grammarHit(container));
      const card = await popover("Grammar Point");
      expect(within(card).getByText("eating something")).toBeTruthy();
      expect(card.textContent).not.toContain("noun");
      expect(card.querySelectorAll("p[lang=ja]")).toHaveLength(0);
    });

    it("tints this batch's Grammar Points and underlines earlier ones with a dotted line", () => {
      const { container } = read();
      const batch = grammarHit(container);
      expect(batch.getAttribute("data-grammar")).toBe("batch");
      expect(batch.textContent).toBe("を食べる(たべる)");
      const earlier = container.querySelector("button.grammar-earlier")!;
      expect(earlier.getAttribute("data-grammar")).toBe("earlier");
      expect(earlier.textContent).toBe("ので");
    });

    it("looks the Grammar Point up, not the Word inside it, and names the passage it was read in", async () => {
      const { onLookup, container } = read(text, vi.fn().mockResolvedValue(grammarLookup(true)));
      fireEvent.focus(grammarHit(container));
      await popover("Grammar Point");
      expect(onLookup).toHaveBeenCalledTimes(1);
      expect(onLookup).toHaveBeenCalledWith({ kind: "grammar_point", targetId: BATCH_POINT, passageId: PASSAGE });
    });

    it("shows pattern, meaning and formation, with a link to the Grammar Point", async () => {
      const { container } = read(text, vi.fn().mockResolvedValue(grammarLookup(true)));
      fireEvent.focus(grammarHit(container));
      const card = within(await popover("Grammar Point"));
      await waitFor(() => expect(card.getByText("〜を食べる")).toBeTruthy());
      expect(card.getByText("eating something")).toBeTruthy();
      expect(card.getByText("noun + を + verb")).toBeTruthy();
      expect(card.getByRole("link", { name: "Open Grammar Point" }).getAttribute("href")).toBe(`/browse/items/${BATCH_POINT}`);
    });

    it("offers Learn now only for a Grammar Point the Learner has not met", async () => {
      const { container } = read(text, vi.fn().mockResolvedValue(grammarLookup(false)));
      fireEvent.focus(grammarHit(container));
      const learn = await screen.findByRole("link", { name: "Learn now" });
      expect(learn.getAttribute("href")).toBe(`/learn?now=${BATCH_POINT}`);
      cleanup();
      const met = read(text, vi.fn().mockResolvedValue(grammarLookup(true)));
      fireEvent.focus(grammarHit(met.container));
      await screen.findByRole("link", { name: "Open Grammar Point" });
      expect(screen.queryByRole("link", { name: "Learn now" })).toBeNull();
    });
  });

  describe("Words", () => {
    it("makes a button of a Word outside any Grammar Point, and none of a run that is no Word", () => {
      read();
      expect(screen.getByRole("button", { name: "見る" }).className).toBe("word");
      expect(screen.getByRole("button", { name: "見る" }).tabIndex).toBe(0);
      expect(screen.queryByRole("button", { name: /パン/ })).toBeNull();
    });

    it("shows a Word's reading and meaning on hover, once, and logs it as a Lookup", async () => {
      const { onLookup } = read();
      expect(screen.queryByRole("tooltip")).toBeNull();
      const word = screen.getByRole("button", { name: "見る" });
      fireEvent.mouseEnter(word.parentElement!);
      const tip = await popover("Word");
      await waitFor(() => expect(tip.textContent).toBe("食べる たべるto eat; to devour"));
      expect(onLookup).toHaveBeenCalledWith({ kind: "word", targetId: OTHER, passageId: PASSAGE });
      expect(screen.queryByRole("link", { name: "Learn now" })).toBeNull();
      fireEvent.mouseLeave(word.parentElement!);
      expect(screen.queryByRole("tooltip")).toBeNull();
      fireEvent.mouseEnter(word.parentElement!);
      await popover("Word");
      expect(onLookup).toHaveBeenCalledTimes(1);
    });

    it("shows the same on focus and on tap, and goes on Escape", async () => {
      read();
      const word = screen.getByRole("button", { name: "見る" });
      fireEvent.focus(word);
      await popover("Word");
      expect(word.getAttribute("aria-describedby")).toBe(screen.getByRole("tooltip").id);
      fireEvent.keyDown(word, { key: "Escape" });
      expect(screen.queryByRole("tooltip")).toBeNull();
      fireEvent.blur(word);
      fireEvent.click(word);
      await popover("Word");
      fireEvent.blur(word);
      expect(screen.queryByRole("tooltip")).toBeNull();
    });

    it("leaves the reading out when the Word has none", async () => {
      read(text, vi.fn().mockResolvedValue({ ...wordLookup, reading: null }));
      fireEvent.focus(screen.getByRole("button", { name: "見る" }));
      const tip = await popover("Word");
      await waitFor(() => expect(tip.textContent).toBe("食べるto eat; to devour"));
    });

    it("leaves the reading out and says No level in the Words list gloss when the Word has neither", async () => {
      read(text, vi.fn().mockResolvedValue({ ...wordLookup, reading: null, level: null }));
      flip("Words");
      fireEvent.click(within(wordList()!).getByRole("button", { name: /食べる/ }));
      await waitFor(() => expect(screen.getByRole("status").textContent).toBe("食べる No levelto eat; to devourClose"));
    });

    it("says so when the Word could not be looked up, and tries again on the next hover", async () => {
      const onLookup = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(wordLookup);
      read(text, onLookup);
      const word = screen.getByRole("button", { name: "見る" });
      fireEvent.focus(word);
      expect((await screen.findByRole("alert")).textContent).toBe("This did not load.");
      fireEvent.blur(word);
      fireEvent.focus(word);
      await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("to eat"));
      expect(onLookup).toHaveBeenCalledTimes(2);
    });
  });

  describe("the Confidence mark", () => {
    const markOf = (container: HTMLElement) => container.querySelector(".reader-title [data-confidence]")!;

    it.each([
      ["high", "確認済み"],
      ["medium", "修正済み"],
      ["low", "要注意"],
    ] as const)("names a %s text %s, as its accessible name and its hover text", (confidence, label) => {
      const { container } = read({ ...text, confidence });
      expect(screen.getByRole("img", { name: label })).toBe(markOf(container));
      expect(markOf(container).querySelector(".confidence-tip")!.textContent).toBe(label);
      expect(markOf(container).tabIndex).toBe(0);
    });

    it("differs in shape, not only colour: filled, half, hollow", () => {
      const shapes = (["high", "medium", "low"] as const).map((confidence) => {
        const { container } = read({ ...text, confidence });
        const svg = markOf(container).querySelector("svg")!.innerHTML;
        cleanup();
        return svg;
      });
      expect(new Set(shapes).size).toBe(3);
      expect(shapes[0]).toContain('fill="currentColor"');
      expect(shapes[1]).toContain("path");
      expect(shapes[2]).not.toContain('fill="currentColor"');
    });

    it("sits by the title and shows nothing for a text approved before ADR 0026", () => {
      const { container } = read();
      expect(markOf(container).parentElement!.querySelector("h1")!.textContent).toBe("朝ごはん");
      cleanup();
      expect(read({ ...text, confidence: null }).container.querySelector("[data-confidence]")).toBeNull();
    });
  });

  describe("Comprehension Marks", () => {
    it("offers ✓ and ✗ in a Grammar Point's popover and saves the one pressed", async () => {
      const { container, onMark } = read(text, vi.fn().mockResolvedValue(grammarLookup(true)));
      fireEvent.focus(grammarHit(container));
      const card = within(await popover("Grammar Point"));
      await waitFor(() => expect(card.getByRole("button", { name: "Understood" })).toBeTruthy());
      expect(card.queryByRole("alert")).toBeNull();
      expect(card.getByRole("button", { name: "Understood" }).textContent).toBe("✓");
      expect(card.getByRole("button", { name: "Not understood" }).textContent).toBe("✗");
      fireEvent.click(card.getByRole("button", { name: "Understood" }));
      await waitFor(() => expect(grammarHit(container).getAttribute("data-mark")).toBe("understood"));
      expect(onMark).toHaveBeenCalledWith({ grammarPointId: BATCH_POINT, occurrence: 0, mark: "understood" });
      expect(card.getByRole("button", { name: "Understood" }).getAttribute("aria-pressed")).toBe("true");
      expect(card.queryByRole("alert")).toBeNull();
      fireEvent.click(card.getByRole("button", { name: "Not understood" }));
      await waitFor(() => expect(grammarHit(container).className).toContain("mark-not_understood"));
      expect(onMark).toHaveBeenLastCalledWith({ grammarPointId: BATCH_POINT, occurrence: 0, mark: "not_understood" });
    });

    it("starts from the marks already saved", () => {
      const { container } = read({ ...text, marks: [{ grammarPointId: BATCH_POINT as never, occurrence: 0, mark: "not_understood" }] });
      expect(grammarHit(container).getAttribute("data-mark")).toBe("not_understood");
      expect(container.querySelector("button.grammar-earlier")!.getAttribute("data-mark")).toBeNull();
    });

    it("keeps the old tint and says so when the mark could not be saved", async () => {
      const { container } = read(text, vi.fn().mockResolvedValue(grammarLookup(true)), finishing(), vi.fn().mockRejectedValue(new Error("down")));
      fireEvent.focus(grammarHit(container));
      fireEvent.click(await screen.findByRole("button", { name: "Understood" }));
      expect((await screen.findByRole("alert")).textContent).toBe("That could not be saved.");
      expect(grammarHit(container).getAttribute("data-mark")).toBeNull();
    });

    it("offers no ✓ or ✗ where the text has no Batch Text to mark", async () => {
      const { container } = read({ ...text, batchTextId: null }, vi.fn().mockResolvedValue(grammarLookup(true)), finishing(), null);
      fireEvent.focus(grammarHit(container));
      await screen.findByRole("link", { name: "Open Grammar Point" });
      expect(screen.queryByRole("button", { name: "Understood" })).toBeNull();
    });

    it("closes the popover on Escape and when focus leaves, and on no other key", async () => {
      const { container } = read(text, vi.fn().mockResolvedValue(grammarLookup(true)));
      fireEvent.focus(grammarHit(container));
      await popover("Grammar Point");
      fireEvent.keyDown(grammarHit(container), { key: "a" });
      expect(screen.getByRole("dialog")).toBeTruthy();
      fireEvent.keyDown(grammarHit(container), { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
      fireEvent.focus(grammarHit(container));
      await popover("Grammar Point");
      fireEvent.blur(grammarHit(container), { relatedTarget: document.body });
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  describe("the ending", () => {
    it("ends the text with おわり, that nothing here is graded, and the way back to Today", () => {
      read();
      expect(screen.getByText("おわり")).toBeTruthy();
      expect(screen.getByText("Read. Nothing here is graded")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Back to Today" }).getAttribute("href")).toBe("/");
      expect(screen.queryByRole("button", { name: "Done for now" })).toBeNull();
    });

    it("offers Next Unread → once the text is marked read and another waits", async () => {
      const { finish } = read(text, undefined, finishing("00000000-0000-7000-8000-0000000000a2"));
      const next = await screen.findByRole("link", { name: "Next Unread →" });
      expect(next.getAttribute("href")).toBe("/reading/texts/00000000-0000-7000-8000-0000000000a2");
      expect(next.className).toBe("btn btn--primary btn--big");
      expect(finish.read).toHaveBeenCalledTimes(1);
    });

    it("offers no Next Unread when none waits", async () => {
      const { finish } = read();
      await waitFor(() => expect(finish.read).toHaveBeenCalled());
      expect(screen.queryByRole("link", { name: /Next Unread/ })).toBeNull();
    });

    it("marks the text read only once the Learner reaches the ending", async () => {
      scrolling({ height: 1000, visible: 400 });
      const { finish } = read();
      expect(finish.read).not.toHaveBeenCalled();
      scrollTo(400);
      expect(finish.read).not.toHaveBeenCalled();
      scrollTo(590);
      await waitFor(() => expect(finish.read).toHaveBeenCalledTimes(1));
    });

    it("says so when the text could not be marked read, and tries again on request", async () => {
      const failing = { read: vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue("00000000-0000-7000-8000-0000000000a2"), back: { to: "/", label: "Back to Today" } };
      read(text, undefined, failing);
      expect((await screen.findByRole("alert")).textContent).toContain("could not be saved");
      expect(screen.queryByRole("link", { name: /Next Unread/ })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      await screen.findByRole("link", { name: "Next Unread →" });
      expect(screen.queryByRole("alert")).toBeNull();
      expect(failing.read).toHaveBeenCalledTimes(2);
    });
  });

  describe("the water", () => {
    const water = () => vi.mocked(Screen).mock.calls.at(-1)![0].water as { low: number; high: number; at: number };

    it("holds a low band of 8-15% that rises as the Learner reads", () => {
      scrolling({ height: 1000, visible: 400 });
      read();
      expect(vi.mocked(Screen).mock.calls[0]![0].water.at).toBe(0);
      expect(water()).toEqual({ low: 0.08, high: 0.15, at: 0 });
      scrollTo(300);
      expect(water().at).toBe(0.5);
      scrollTo(600);
      expect(water().at).toBe(1);
    });

    it("carries the gloss in the seabed, not in the text, and lets it go on Close", async () => {
      const { container } = read();
      flip("Words");
      fireEvent.click(within(wordList()!).getByRole("button", { name: /^食べる/ }));
      const gloss = await screen.findByRole("status");
      expect(gloss.closest("[data-tide=seabed]")).not.toBeNull();
      expect(container.querySelector("[data-tide=sky] [role=status]")).toBeNull();
      fireEvent.click(within(gloss).getByRole("button", { name: "Close" }));
      expect(screen.queryByRole("status")).toBeNull();
    });

    const tapWordAt = async (wordBottom: number, glossTop: number) => {
      const { scrollBy } = scrolling({ height: 1000, visible: 400 });
      read();
      flip("Words");
      const word = within(wordList()!).getByRole("button", { name: /^食べる/ });
      word.getBoundingClientRect = () => ({ bottom: wordBottom }) as DOMRect;
      Element.prototype.getBoundingClientRect = () => ({ top: glossTop }) as DOMRect;
      fireEvent.click(word);
      await screen.findByRole("status");
      return scrollBy;
    };

    it("scrolls a tapped word onto dry land when the water would cover it", async () => {
      const scrollBy = await tapWordAt(560, 500);
      await waitFor(() => expect(scrollBy).toHaveBeenCalledWith({ top: 560 - (500 - DRY_ROOM), behavior: "smooth" }));
    });

    it("scrolls even a word the water would cover by a single pixel", async () => {
      const scrollBy = await tapWordAt(500 - DRY_ROOM + 1, 500);
      await waitFor(() => expect(scrollBy).toHaveBeenCalledWith({ top: 1, behavior: "smooth" }));
    });

    it("leaves the text where it is when the tapped word stays dry", async () => {
      const scrollBy = await tapWordAt(100, 500);
      expect(scrollBy).not.toHaveBeenCalled();
    });
  });

  it("names the episode and level, and credits its sources", () => {
    read();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("朝ごはん");
    expect(screen.getByText("Episode 2 · N5")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Tatoeba/ }).getAttribute("href")).toBe("https://tatoeba.org");
  });

  it("names an Unlevelled episode's level in words", () => {
    read({ ...text, episode: { level: "unlevelled", number: 1 } });
    expect(screen.getByText("Episode 1 · Unlevelled")).toBeTruthy();
  });

  it("shows no episode line for a plain Reading Passage", () => {
    read({ ...text, episode: null });
    expect(screen.queryByText(/Episode/)).toBeNull();
  });
});

describe("the reader's word list", () => {
  it("lists each Word once in reading order, never a run that is no Word", () => {
    expect(wordsOf(text).map((w) => [w.text, w.wordId])).toEqual([
      ["食べる", WORD],
      ["見る", OTHER],
    ]);
  });

  it("comes in beside the text when Words is pressed, and goes when it is pressed again", () => {
    const { container } = read();
    flip("Words");
    expect(pressed("Words")).toBe("true");
    expect(container.querySelector(".reader")!.getAttribute("data-words")).toBe("true");
    expect(within(wordList()!).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["食べる(たべる)", "見る"]);
    flip("Words");
    expect(wordList()).toBeNull();
  });

  it("follows the Furigana switch", () => {
    read();
    flip("Words");
    flip("Furigana");
    expect(within(wordList()!).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["食べる", "見る"]);
  });

  it("looks up a Word pressed in the list, even one that sits in a Grammar Point in the text", async () => {
    const { onLookup } = read();
    flip("Words");
    fireEvent.click(within(wordList()!).getByRole("button", { name: /食べる/ }));
    await screen.findByRole("status");
    expect(onLookup).toHaveBeenCalledWith({ kind: "word", targetId: WORD, passageId: PASSAGE });
  });

  it("says so when the text has no Words", () => {
    read({ ...text, sentences: [{ id: "00000000-0000-7000-8000-000000000004", runs: [run("パン")] }] });
    flip("Words");
    expect(within(wordList()!).getByText("This text has no Words to look up.")).toBeTruthy();
    expect(within(wordList()!).queryAllByRole("listitem")).toEqual([]);
  });

  it("says nothing of the kind when there are Words", () => {
    read();
    flip("Words");
    expect(screen.queryByText("This text has no Words to look up.")).toBeNull();
  });
});

describe("EpisodeList", () => {
  it("holds still water at a fixed low tide while the list is up", () => {
    render(
      <MemoryRouter>
        <EpisodeList lists={{ unread: [], levels: [] }} />
      </MemoryRouter>,
    );
    expect(vi.mocked(useWater).mock.calls.map(([water]) => water)).toEqual([STILL]);
    expect(STILL).toEqual({ still: 0.2 });
  });

  const U1 = "00000000-0000-7000-8000-0000000000a1";
  const U2 = "00000000-0000-7000-8000-0000000000a2";
  const B1 = "00000000-0000-7000-8000-0000000000b1";
  const B2 = "00000000-0000-7000-8000-0000000000b2";
  const B3 = "00000000-0000-7000-8000-0000000000b3";
  const lists: EpisodeLists = {
    unread: [
      { id: U1, episode: 3, title: "公園", at: "2026-02-04T10:00:00Z", level: "N5" },
      { id: U2, episode: 1, title: "雨", at: "2026-02-05T10:00:00Z", level: "N4" },
    ],
    levels: [
      {
        level: "N5",
        episodes: [
          { id: B1, episode: 1, title: "朝ごはん", at: "2026-02-01T10:00:00Z" },
          { id: B3, episode: 2, title: "学校", at: "2026-02-03T10:00:00Z" },
        ],
      },
      { level: "unlevelled", episodes: [{ id: B2, episode: 1, title: "旅", at: "2026-02-02T10:00:00Z" }] },
    ],
  };
  const none: EpisodeLists = { unread: [], levels: [] };
  const show = (value: EpisodeLists) =>
    render(
      <MemoryRouter>
        <Routes>
          <Route path="*" element={<EpisodeList lists={value} />} />
        </Routes>
      </MemoryRouter>,
    );

  it("lists the Unread texts first, the first to read leading with a Read button that opens it", () => {
    show(lists);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Reading");
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Unread", "Earlier episodes"]);
    expect(screen.getByRole("heading", { level: 3, name: "公園" })).toBeTruthy();
    expect(screen.getByText("Episode 3 · N5")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Read" }).getAttribute("href")).toBe(`/reading/texts/${U1}`);
    expect(screen.getByRole("link", { name: "Read" }).className).toBe("btn btn--primary btn--big");
  });

  it("lists the other Unread texts plainly below it, each linking to its text", () => {
    show(lists);
    const unread = within(screen.getByRole("region", { name: "Unread" })).getAllByRole("listitem");
    expect(unread.map((li) => li.textContent)).toEqual(["雨Episode 1 · N4"]);
    expect(within(unread[0]!).getByRole("link").getAttribute("href")).toBe(`/reading/texts/${U2}`);
  });

  it("lists earlier episodes per level, in order, below the Unread ones", () => {
    show(lists);
    const earlier = within(screen.getByRole("region", { name: "Earlier episodes" }));
    expect(earlier.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["N5", "Unlevelled"]);
    expect(earlier.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["朝ごはんEpisode 1", "学校Episode 2", "旅Episode 1"]);
    expect(within(earlier.getAllByRole("listitem")[1]!).getByRole("link").getAttribute("href")).toBe(`/reading/texts/${B3}`);
  });

  it("has no Unread section when everything is read", () => {
    show({ unread: [], levels: lists.levels });
    expect(screen.queryByRole("heading", { name: "Unread" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Read" })).toBeNull();
    expect(screen.getByRole("region", { name: "Earlier episodes" })).toBeTruthy();
    expect(screen.queryByText(/No stories yet/)).toBeNull();
  });

  it("lists a lone Unread text with its Read button and no list below it", () => {
    const { container } = show({ unread: [lists.unread[0]!], levels: [] });
    expect(screen.getByRole("link", { name: "Read" })).toBeTruthy();
    expect(container.querySelector("ul.story-list")).toBeNull();
  });

  it("lists earlier episodes even when only one level has any", () => {
    show({ unread: [], levels: [lists.levels[0]!] });
    const earlier = within(screen.getByRole("region", { name: "Earlier episodes" }));
    expect(earlier.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["N5"]);
  });

  it("has no earlier episodes to list when nothing was read yet", () => {
    show({ unread: lists.unread, levels: [] });
    expect(screen.getByRole("link", { name: "Read" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Earlier episodes" })).toBeNull();
    expect(screen.queryByText(/No stories yet/)).toBeNull();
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
    expect(screen.getByText("Finish a Learn batch and your first one arrives.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Learn a batch" }).getAttribute("href")).toBe("/learn");
  });

  it("offers no way to Learn once there are stories", () => {
    show(lists);
    expect(screen.queryByRole("link", { name: "Learn a batch" })).toBeNull();
    expect(screen.queryByText(/No stories yet/)).toBeNull();
  });
});
