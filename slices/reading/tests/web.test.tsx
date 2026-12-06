// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EpisodeLists, LookupView, Run, TextView } from "../contract.ts";
import { EpisodeList } from "../web/EpisodeList.tsx";
import { piecesOf, TextReader, wordsOf } from "../web/TextReader.tsx";

afterEach(cleanup);

const WORD = "00000000-0000-7000-8000-00000000000a";
const OTHER = "00000000-0000-7000-8000-00000000000b";
const BATCH_POINT = "00000000-0000-7000-8000-00000000000c";
const EARLIER_POINT = "00000000-0000-7000-8000-00000000000d";
const PASSAGE = "00000000-0000-7000-8000-000000000064";

const run = (text: string, extra: Partial<Run> = {}): Run => ({ text, reading: null, wordId: null, grammar: null, ...extra });
const text: TextView = {
  passageId: PASSAGE,
  title: "朝ごはん",
  episode: { level: "N5", number: 2 },
  credits: [{ text: "Tatoeba", href: "https://tatoeba.org" }],
  sentences: [
    {
      id: "00000000-0000-7000-8000-000000000002",
      translation: "I eat bread.",
      runs: [
        run("パン"),
        run("を", { grammar: { id: BATCH_POINT as never, kind: "batch" } }),
        run("食べる", { reading: "たべる", wordId: WORD as never, grammar: { id: BATCH_POINT as never, kind: "batch" } }),
      ],
    },
    {
      id: "00000000-0000-7000-8000-000000000003",
      translation: null,
      runs: [
        run("見る", { wordId: OTHER as never }),
        run("ので", { grammar: { id: EARLIER_POINT as never, kind: "earlier" } }),
        run("食べる", { reading: "たべる", wordId: WORD as never }),
      ],
    },
  ],
};

const wordLookup: LookupView = { kind: "word", label: "食べる", reading: "たべる", meanings: ["to eat", "to devour"], level: "N5" };
const grammarLookup = (met: boolean): LookupView => ({ kind: "grammar_point", id: BATCH_POINT as never, pattern: "〜を食べる", meaning: "eating something", formation: ["noun + を + verb"], met });

const read = (value: TextView = text, onLookup = vi.fn().mockResolvedValue(wordLookup), onDone = vi.fn()) => ({
  onLookup,
  onDone,
  ...render(
    <MemoryRouter>
      <TextReader text={value} onLookup={onLookup} onDone={onDone} />
    </MemoryRouter>,
  ),
});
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

  describe("translations", () => {
    it("hides each Sentence's English until that Sentence is tapped", () => {
      read();
      expect(screen.queryByText("I eat bread.")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Show translation" }));
      expect(screen.getByText("I eat bread.")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Hide translation" }));
      expect(screen.queryByText("I eat bread.")).toBeNull();
    });

    it("offers no translation button for a Sentence that has none", () => {
      read();
      expect(screen.getAllByRole("button", { name: "Show translation" })).toHaveLength(1);
    });
  });

  describe("Grammar Points", () => {
    it("groups the runs of one Grammar Point into a single button, so a pattern is one tap target", () => {
      expect(piecesOf(text.sentences[0]!.runs).map((p) => [p.grammar?.id ?? null, p.runs.map((r) => r.text)])).toEqual([
        [null, ["パン"]],
        [BATCH_POINT, ["を", "食べる"]],
      ]);
      expect(piecesOf([run("a", { grammar: { id: BATCH_POINT as never, kind: "batch" } }), run("b"), run("c", { grammar: { id: BATCH_POINT as never, kind: "batch" } })]).map((p) => p.runs.length)).toEqual([1, 1, 1]);
    });

    it("joins adjacent runs of one Grammar Point wherever they start, even as the first piece", () => {
      const batch = { grammar: { id: BATCH_POINT as never, kind: "batch" as const } };
      const texts = (runs: Run[]) => piecesOf(runs).map((p) => p.runs.map((r) => r.text));
      expect(texts([run("a", batch), run("b", batch)])).toEqual([["a", "b"]]);
      expect(texts([run("x"), run("y"), run("a", batch), run("b", batch)])).toEqual([["x"], ["y"], ["a", "b"]]);
    });

    it("leaves out the formation line when the Grammar Point has none", async () => {
      const { container } = read(text, vi.fn().mockResolvedValue({ ...grammarLookup(true), formation: [] }));
      fireEvent.click(container.querySelector("button.grammar-batch")!);
      await screen.findByRole("status");
      expect(within(screen.getByRole("status")).getByText("eating something")).toBeTruthy();
      expect(screen.getByRole("status").querySelectorAll("p")).toHaveLength(1);
    });

    it("tints this batch's Grammar Points and underlines earlier ones with a dotted line", () => {
      const { container } = read();
      const batch = container.querySelector("button.grammar-batch")!;
      expect(batch.getAttribute("data-grammar")).toBe("batch");
      expect(batch.textContent).toBe("を食べる(たべる)");
      const earlier = container.querySelector("button.grammar-earlier")!;
      expect(earlier.getAttribute("data-grammar")).toBe("earlier");
      expect(earlier.textContent).toBe("ので");
    });

    it("looks the Grammar Point up, not the Word inside it, and names the passage it was read in", async () => {
      const { onLookup, container } = read(text, vi.fn().mockResolvedValue(grammarLookup(true)));
      fireEvent.click(container.querySelector("button.grammar-batch")!);
      await screen.findByRole("status");
      expect(onLookup).toHaveBeenCalledTimes(1);
      expect(onLookup).toHaveBeenCalledWith({ kind: "grammar_point", targetId: BATCH_POINT, passageId: PASSAGE });
    });

    it("shows pattern, meaning and formation, with a link to the Grammar Point", async () => {
      const { container } = read(text, vi.fn().mockResolvedValue(grammarLookup(true)));
      fireEvent.click(container.querySelector("button.grammar-batch")!);
      await waitFor(() => expect(screen.getByRole("status").textContent).toContain("〜を食べる"));
      const card = within(screen.getByRole("status"));
      expect(card.getByText("eating something")).toBeTruthy();
      expect(card.getByText("noun + を + verb")).toBeTruthy();
      expect(card.getByRole("link", { name: "Open Grammar Point" }).getAttribute("href")).toBe(`/browse/items/${BATCH_POINT}`);
    });

    it("offers Learn now only for a Grammar Point the Learner has not met", async () => {
      const { container } = read(text, vi.fn().mockResolvedValue(grammarLookup(false)));
      fireEvent.click(container.querySelector("button.grammar-batch")!);
      const learn = await screen.findByRole("link", { name: "Learn now" });
      expect(learn.getAttribute("href")).toBe(`/learn?now=${BATCH_POINT}`);
      cleanup();
      const met = read(text, vi.fn().mockResolvedValue(grammarLookup(true)));
      fireEvent.click(met.container.querySelector("button.grammar-batch")!);
      await screen.findByRole("status");
      expect(screen.queryByRole("link", { name: "Learn now" })).toBeNull();
    });
  });

  describe("Words", () => {
    it("makes a button of a Word outside any Grammar Point, and none of a run that is no Word", () => {
      read();
      expect(screen.getByRole("button", { name: "見る" }).className).toBe("word");
      expect(screen.queryByRole("button", { name: /パン/ })).toBeNull();
    });

    it("looks a Word up when tapped and shows its reading, meaning and level, with no Learn now", async () => {
      const { onLookup } = read();
      expect(screen.queryByRole("status")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /^食べる/ }));
      await waitFor(() => expect(screen.getByRole("status").textContent).toBe("食べる たべる N5to eat; to devour"));
      expect(onLookup).toHaveBeenCalledWith({ kind: "word", targetId: WORD, passageId: PASSAGE });
      expect(screen.queryByRole("link", { name: "Learn now" })).toBeNull();
    });

    it("leaves the reading out when the Word has none, and says when it has no level", async () => {
      read(text, vi.fn().mockResolvedValue({ ...wordLookup, reading: null, level: null }));
      fireEvent.click(screen.getByRole("button", { name: "見る" }));
      await waitFor(() => expect(screen.getByRole("status").textContent).toBe("食べる No levelto eat; to devour"));
    });
  });

  it("ends the session on Done for now", () => {
    const { onDone } = read();
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Done for now" }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("makes Done for now the big primary button", () => {
    read();
    expect(screen.getByRole("button", { name: "Done for now" }).className).toBe("btn btn--primary btn--big");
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
    read({ ...text, sentences: [{ id: "00000000-0000-7000-8000-000000000004", translation: null, runs: [run("パン")] }] });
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
