// why: @vitest-environment happy-dom, because the screens render into a DOM
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudyItemId } from "@ibbun/shared";
import type { Question, Verdict } from "../contract.ts";
import type { CramClient, Result } from "./client.ts";
import { pathToGap } from "./flight.ts";
import { EXAMPLE_ID, fakeClient, ID_A, ID_B, openCram, question } from "./testing.tsx";

type Flight = { card: Element; options: KeyframeAnimationOptions; onfinish?: () => void };
let flights: Flight[];
const motion = (reduced: boolean) => vi.stubGlobal("matchMedia", () => ({ matches: reduced }));

beforeEach(() => {
  flights = [];
  motion(true);
  Element.prototype.animate = vi.fn(function (this: Element, _frames: Keyframe[], options: KeyframeAnimationOptions) {
    const flight: Flight = { card: this, options };
    flights.push(flight);
    return flight as unknown as Animation;
  }) as unknown as Element["animate"];
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "animate");
});

const practise = async (client: CramClient = fakeClient(), items: StudyItemId[] = [ID_A]) => {
  openCram(client, `/cram?items=${items.join(",")}`);
  await screen.findByText("to take");
  return client;
};
const button = (name: string | RegExp) => screen.queryByRole<HTMLButtonElement>("button", { name });
const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole("button", { name }));
const status = async () => (await screen.findByRole("status")).textContent;
const take = async (pattern: string) => {
  await press(pattern);
  return status();
};
const field = () => screen.getByRole<HTMLInputElement>("textbox", { name: "The missing Japanese" });
const type = (value: string) => {
  fireEvent.change(field(), { target: { value } });
  fireEvent.click(button(/^Check/)!);
};
const sent = (client: CramClient) => vi.mocked(client.submit).mock.calls.map(([submission]) => submission);
const left = () => document.querySelector(".cram-count")!.textContent;
const filled = () => document.querySelector(".filled");
const grading = (verdict: Verdict) => fakeClient({ submit: vi.fn(async () => ({ ok: true as const, data: verdict })) });

describe("a card to take", () => {
  it("is asked with the Sentence, its translation and the cards face up, and no field", async () => {
    await practise();
    expect(left()).toBe("1 to take");
    expect(screen.getByLabelText("blank")).toBeTruthy();
    expect(screen.getByText("I climbed it last week.")).toBeTruthy();
    expect(screen.getByText("Take the card that fits.")).toBeTruthy();
    expect(button("山")!.disabled).toBe(false);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("fills the gap and leaves the mat when it is the right one", async () => {
    const client = await practise();
    expect(await take("山")).toBe("Right.山 mountain");
    expect(sent(client)).toEqual([{ studyItemId: ID_A, exampleId: EXAMPLE_ID, facets: [{ facet: "japanese", input: "" }], attempts: [], hintsOpened: [], revealed: false, taken: ID_A, timeToAnswerMs: expect.any(Number) }]);
    expect(sent(client)[0]!.timeToAnswerMs).toBeLessThan(60_000);
    expect(filled()!.textContent).toBe("山");
    expect(filled()!.getAttribute("data-verdict")).toBe("right");
    expect(button("山")).toBeNull();
    expect(button("川")!.disabled).toBe(true);
  });

  it("is raised after a miss, with the meaning of both, and the missed one is marked", async () => {
    await practise();
    expect(await take("川")).toBe("It was 山.川 river山 mountain");
    expect(filled()!.getAttribute("data-verdict")).toBe("miss");
    expect([button("山")!, button("川")!].map((b) => [b.hasAttribute("data-asked"), b.hasAttribute("data-raised"), b.hasAttribute("data-missed")])).toEqual([[true, true, false], [false, false, true]]);
  });

  it("is raised by Show answer, which counts as a miss", async () => {
    const client = await practise();
    expect(await take("Show answer")).toBe("It was 山.山 mountain");
    expect(sent(client)[0]).toMatchObject({ revealed: true });
    expect(sent(client)[0]).not.toHaveProperty("taken");
    expect(document.querySelectorAll("[data-missed]")).toHaveLength(0);
  });

  it("is sent once, however often the Learner taps", async () => {
    let grade = (_: Result<Verdict>) => {};
    const client = await practise(fakeClient({ submit: vi.fn(() => new Promise<Result<Verdict>>((resolve) => (grade = resolve))) }));
    await press("川");
    await press("山");
    expect(button("Show answer")!.disabled).toBe(true);
    expect(sent(client)).toHaveLength(1);
    await act(async () => grade({ ok: false, status: 500, message: "try again" }));
    expect(screen.getByRole("alert").textContent).toBe("try again");
    await press("山");
    expect(sent(client)).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("the hint", () => {
  it("opens on request and is reported", async () => {
    const client = await practise();
    expect(screen.queryByText("tall")).toBeNull();
    await press("Hint");
    expect(screen.getByText("tall")).toBeTruthy();
    expect(button("Hint")).toBeNull();
    await take("山");
    expect(sent(client)[0]!.hintsOpened).toEqual(["hint"]);
  });

  it("is not offered when the Example has none, and no empty strip is left under the Sentence", async () => {
    await practise(fakeClient({ question: async (id) => ({ ok: true, data: question(id, { hint: null, translationEn: null }) }) }));
    expect(button("Hint")).toBeNull();
    expect(document.querySelector(".reading-en")).toBeNull();
  });
});

describe("cards face down", () => {
  const down = async (client?: CramClient, items?: StudyItemId[]) => {
    const used = await practise(client, items);
    await press("Cards down");
    return used;
  };

  it("put a field under the Sentence, with the cursor in it, until the answer is graded", async () => {
    const client = await down();
    const typing = () => document.querySelector(".cram-play")!.hasAttribute("data-field");
    expect(screen.getAllByRole("button", { name: "Face-down card" }).every((b) => b.hasAttribute("disabled"))).toBe(true);
    expect(document.querySelectorAll("[data-down]")).toHaveLength(2);
    expect(document.activeElement).toBe(field());
    expect(field().value).toBe("");
    expect(screen.queryByText("Take the card that fits.")).toBeNull();
    expect(typing()).toBe(true);
    type("やま");
    expect(await status()).toBe("Right.山 mountain");
    expect(typing()).toBe(false);
    expect(document.querySelectorAll("[data-down]")).toHaveLength(0);
    expect(sent(client)[0]).toMatchObject({ facets: [{ facet: "japanese", input: "やま" }], revealed: false });
    expect(sent(client)[0]).not.toHaveProperty("taken");
  });

  it("say what was typed after a miss, and nothing of it after Show answer", async () => {
    await down();
    type("かわ");
    expect(await status()).toBe("It was 山.You typed かわ山 mountain");
    cleanup();
    await down();
    fireEvent.change(field(), { target: { value: "かわ" } });
    expect(await take("Show answer")).toBe("It was 山.山 mountain");
  });

  it("stay down for the next card, and can be turned up again", async () => {
    await down(fakeClient(), [ID_A, ID_B]);
    type("やま");
    await press(/^Next/);
    await waitFor(() => expect(left()).toBe("1 to take"));
    expect(field()).toBeTruthy();
    await press("Cards up");
    expect(button("山")!.disabled).toBe(false);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("ask again for an alternate or no answer, sending nothing, then send the tries along", async () => {
    const client = await down();
    type("お山");
    expect(screen.getByRole("alert").textContent).toBe("That works, but we want the plain form.");
    type("q");
    expect(screen.getByRole("alert").textContent).toBe("Type your answer in Japanese.");
    type(" ");
    expect(client.submit).not.toHaveBeenCalled();
    type("やま");
    await status();
    expect(sent(client)[0]!.attempts).toEqual([{ facet: "japanese", input: "お山" }, { facet: "japanese", input: "q" }]);
  });

  it("show the server's own request for another try, and its word on a wrong answer", async () => {
    await down(grading({ status: "retry", results: [{ facet: "japanese", outcome: "retry", message: "Try the plain form." }] }));
    type("やま");
    expect((await screen.findByRole("alert")).textContent).toBe("Try the plain form.");
    cleanup();
    await down(grading({ status: "graded", passed: false, results: [{ facet: "japanese", outcome: "fail", message: "That is the river." }] }));
    type("かわ");
    expect(await status()).toContain("That is the river.");
  });
});

describe("the flight", () => {
  beforeEach(() => {
    motion(false);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return this.classList.contains("gap") ? new DOMRect(400, 100, 20, 50) : new DOMRect(100, 300, 70, 100);
    });
  });

  it("lifts the card, then takes it into the gap at the gap's size", () => {
    expect(pathToGap(new DOMRect(100, 300, 70, 100), new DOMRect(400, 100, 20, 50))).toEqual([
      { transform: "none", opacity: 1 },
      { offset: 0.36, transform: "translate(27.5px, -53.25px) scale(1.1)", opacity: 1 },
      { transform: "translate(275px, -225px) scale(0.5)", opacity: 0.1 },
    ]);
  });

  it("leaves the gap open until the card lands", async () => {
    await practise();
    await take("山");
    expect(flights).toHaveLength(1);
    expect(flights[0]!.card.getAttribute("aria-label")).toBe("山");
    expect(flights[0]!.options).toMatchObject({ duration: 540, delay: 0 });
    expect(screen.getByLabelText("blank")).toBeTruthy();
    act(() => flights[0]!.onfinish!());
    expect(filled()!.textContent).toBe("山");
    expect(button("山")).toBeNull();
  });

  it("waits for the cards to turn over when the answer was typed", async () => {
    await practise();
    await press("Cards down");
    type("やま");
    await status();
    expect(flights[0]!.options.delay).toBe(420);
  });

  it("does not happen after a miss, which fills the gap at once", async () => {
    await practise();
    await take("川");
    expect(flights).toEqual([]);
    expect(filled()!.textContent).toBe("山");
  });

  it("does not happen under reduced motion", async () => {
    motion(true);
    await practise();
    await take("山");
    expect(flights).toEqual([]);
    expect(filled()!.textContent).toBe("山");
  });

  it("does not happen where the card has no size", async () => {
    vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue(new DOMRect());
    await practise();
    await take("山");
    expect(flights).toEqual([]);
    expect(filled()).toBeTruthy();
  });
});

describe("Next", () => {
  it("sweeps the cards away, once, before the next one is asked", async () => {
    motion(false);
    await practise(fakeClient(), [ID_A, ID_B]);
    await take("川");
    const leaving = () => document.querySelector(".cram-play")!.hasAttribute("data-leaving");
    expect(leaving()).toBe(false);
    await press(/^Next/);
    expect(leaving()).toBe(true);
    expect(button(/^Next/)!.disabled).toBe(true);
    expect(left()).toBe("2 to take");
    await waitFor(() => expect(left()).toBe("1 to take"));
    expect(leaving()).toBe(false);
  });

  it("lengthens the line of what is done", async () => {
    await practise(fakeClient(), [ID_A, ID_B]);
    const line = () => document.querySelector<HTMLElement>(".cram-progress i")!.style.getPropertyValue("scale");
    expect(line()).toBe("0 1");
    await take("山");
    await press(/^Next/);
    await waitFor(() => expect(line()).toBe("0.5 1"));
  });
});

describe("the questions", () => {
  it("are asked for one ahead, each once", async () => {
    const client = await practise(fakeClient(), [ID_A, ID_B]);
    expect(vi.mocked(client.question).mock.calls).toEqual([[ID_A], [ID_B]]);
    await take("山");
    await press(/^Next/);
    await waitFor(() => expect(left()).toBe("1 to take"));
    expect(client.question).toHaveBeenCalledTimes(2);
  });

  it("can be asked for again after one did not load", async () => {
    const ask = vi.fn<CramClient["question"]>(async (id) => ({ ok: true, data: question(id) }));
    ask.mockResolvedValueOnce({ ok: false, status: 0, message: "ibbun could not be reached. Try again." });
    openCram(fakeClient({ question: ask }), `/cram?items=${ID_A}`);
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect((await screen.findByRole("alert")).textContent).toContain("could not be reached");
    await press(/Try again/);
    expect(await screen.findByText("to take")).toBeTruthy();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("are dropped when the Learner has left", async () => {
    let answer = (_: Result<Question>) => {};
    const { unmount } = openCram(fakeClient({ question: () => new Promise((resolve) => (answer = resolve)) }), `/cram?items=${ID_A}`);
    unmount();
    await act(async () => answer({ ok: false, status: 404, message: "nothing" }));
    expect(screen.queryByText("Practice over")).toBeNull();
  });
});

describe("the end", () => {
  const none = { ok: false as const, status: 404, message: "nothing" };
  const fan = () => [...document.querySelectorAll(".cram-fan .grab-card")].map((c) => c.textContent);

  it("counts what was right, fans the cards with the missed ones first, and leaves the schedule alone", async () => {
    await practise(fakeClient({ question: async (id) => ({ ok: true, data: question(id) }) }), [ID_A, ID_B]);
    await take("山");
    await press(/^Next/);
    await waitFor(() => expect(left()).toBe("1 to take"));
    await take("山");
    await press(/^Next/);
    expect(await screen.findByRole("heading", { name: "Practice over" })).toBeTruthy();
    expect(screen.getByText("1 of 2 right first time. Your schedule stays as it was.")).toBeTruthy();
    expect(fan()).toEqual(["川", "山"]);
    expect(screen.queryByText(/No Sentence/)).toBeNull();
    expect(screen.getByRole("link", { name: "Back to Today" }).getAttribute("href")).toBe("/");
  });

  it("fans five cards at most, spread around the middle one", async () => {
    await practise(fakeClient(), Array.from({ length: 6 }, () => ID_A));
    for (let n = 6; n > 0; n--) {
      await waitFor(() => expect(left()).toBe(`${n} to take`));
      await take("山");
      await press(/^Next/);
    }
    await screen.findByRole("heading", { name: "Practice over" });
    const places = [...document.querySelectorAll<HTMLElement>(".cram-fan li")].map((li) => li.style.getPropertyValue("--from-middle"));
    expect(places).toEqual(["-2", "-1", "0", "1", "2"]);
  });

  it("goes back to the shelf with the practised cards still chosen", async () => {
    await practise();
    await take("川");
    await press(/^Next/);
    await press(/Choose more/);
    expect(await screen.findByRole("heading", { name: "Cram" })).toBeTruthy();
    expect((await screen.findByRole("button", { name: /mountain/ })).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("1 chosen");
  });

  it("names a card that had nothing to practise, and does not count it", async () => {
    const client = fakeClient({ question: async (id) => (id === ID_A ? none : { ok: true, data: question(id) }) });
    openCram(client, { pathname: "/cram/practice", state: { items: [{ id: ID_A, pattern: "山" }, { id: ID_B, pattern: "川" }] } });
    await screen.findByText("to take");
    expect(left()).toBe("1 to take");
    await take("川");
    await press(/^Next/);
    expect(await screen.findByText("1 of 1 right first time. Your schedule stays as it was.")).toBeTruthy();
    expect(screen.getByText("No Sentence to practise yet for 山.")).toBeTruthy();
  });

  it.each([
    [["山", "川", "犬"], "山, 川, 犬"],
    [["山", "川", "犬", "猫", "鳥"], "山, 川, 犬 and 2 more"],
    [[null, "川"], "川 and 1 more"],
    [[null], "1 card"],
  ])("keeps the list of cards without a Sentence short: %j", async (patterns, said) => {
    openCram(fakeClient({ question: async () => none }), { pathname: "/cram/practice", state: { items: patterns.map((pattern) => ({ id: ID_A, pattern })) } });
    expect(await screen.findByText(`No Sentence to practise yet for ${said}.`)).toBeTruthy();
  });

  it("says so when there was nothing to practise at all", async () => {
    openCram(fakeClient({ question: async () => none }), `/cram?items=${ID_A},${ID_B}`);
    expect(await screen.findByRole("heading", { name: "Nothing to practise" })).toBeTruthy();
    expect(screen.getByText("No Sentence to practise yet for 2 cards.")).toBeTruthy();
    expect(screen.queryByText(/0 of 0/)).toBeNull();
    expect(fan()).toEqual([]);
    await press(/Choose others/);
    expect(await screen.findByRole("heading", { name: "Cram" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Nothing chosen yet");
  });
});

describe("Cram by keyboard", () => {
  const enter = (on: Element = document.body) => fireEvent.keyDown(on, { key: "Enter" });
  const markOn = (name: RegExp | string) => button(name)!.querySelector("kbd")?.textContent;

  it("checks, goes on and chooses more on Enter", async () => {
    const client = await practise();
    await press("Cards down");
    expect(markOn(/^Check/)).toBe("↵");
    expect(markOn("Show answer")).toBeUndefined();
    fireEvent.change(field(), { target: { value: "やま" } });
    enter(field());
    await status();
    expect(client.submit).toHaveBeenCalledOnce();
    enter();
    await screen.findByRole("heading", { name: "Practice over" });
    enter();
    expect(await screen.findByRole("heading", { name: "Cram" })).toBeTruthy();
  });

  it("puts the cursor in the first field only when a question asks for more than one", async () => {
    const two = question(ID_A, {
      facets: [
        { facet: "japanese", label: "Reading", answerData: { facet: "japanese", accepted: [{ id: "a", written: "山", reading: "やま" }], alternates: [], knownWrong: [] } },
        { facet: "meaning", label: "Meaning", answerData: { facet: "meaning", meanings: [{ id: "m", text: "mountain" }], knownWrong: [] } },
      ],
    });
    await practise(fakeClient({ question: async () => ({ ok: true, data: two }) }));
    await press("Cards down");
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Reading" }));
  });
});
