// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Filled, Gap, GrabCard, Mat, MatScreen, Rail, ReadingCard, TableScreen } from "./index.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "fonts");
});

const cards = [
  { id: "made", pattern: "まで" },
  null,
  { id: "yori", pattern: "より" },
];

describe("GrabCard", () => {
  it("prints the pattern alone, one element per column, with what its type size needs", () => {
    const { container } = render(<GrabCard pattern="てもいいですか" />);
    const card = container.querySelector<HTMLElement>(".grab-card")!;
    expect(card.lang).toBe("ja");
    expect([...card.children].map((c) => c.textContent)).toEqual(["てもいい", "ですか"]);
    expect(card.style.getPropertyValue("--columns")).toBe("2");
    expect(card.style.getPropertyValue("--rows")).toBe("4");
  });
});

describe("ReadingCard", () => {
  it("sets the Sentence in Japanese with its translation under it", () => {
    render(<ReadingCard translation="I like cats more than dogs.">犬<Gap />猫のほうが好きです。</ReadingCard>);
    const card = screen.getByRole("article");
    expect(within(card).getByText(/猫のほうが好きです。/).lang).toBe("ja");
    expect(within(card).getByRole("img", { name: "blank" })).toBeTruthy();
    expect(within(card).getByText("I like cats more than dogs.").lang).toBe("");
  });

  it("leaves the translation out when there is none to show", () => {
    render(<ReadingCard>猫</ReadingCard>);
    expect(screen.getByRole("article").textContent).toBe("猫");
    expect(screen.getByRole("article").children).toHaveLength(1);
  });

  it("sets the Sentence smaller when a wider font arrives after it was fitted, and stops once it is gone", () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, "fonts", { value: fonts, configurable: true });
    let widthPerPx = 10;
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) {
      return parseFloat(this.style.fontSize) * widthPerPx;
    });
    vi.spyOn(window, "getComputedStyle").mockReturnValue({ fontSize: "30px" } as CSSStyleDeclaration);
    const { unmount } = render(<ReadingCard>猫</ReadingCard>);
    const sentence = screen.getByText("猫");
    expect(sentence.style.fontSize).toBe("30px");

    widthPerPx = 15;
    fonts.dispatchEvent(new Event("loadingdone"));
    expect(sentence.style.fontSize).toBe("20px");

    unmount();
    widthPerPx = 10;
    fonts.dispatchEvent(new Event("loadingdone"));
    expect(sentence.style.fontSize).toBe("20px");
  });

  it("marks what fills the gap as taken or missed", () => {
    render(<ReadingCard>犬<Filled verdict="miss">より</Filled></ReadingCard>);
    expect(screen.getByText("より").getAttribute("data-verdict")).toBe("miss");
    expect(screen.getByText("より").tagName).toBe("STRONG");
  });
});

describe("Mat", () => {
  it("offers each card as a button named by its pattern and hands back the one taken", () => {
    const take = vi.fn();
    render(<Mat cards={cards} onTake={take} />);
    const mat = screen.getByRole("group", { name: "Cards on the mat" });
    expect(within(mat).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["まで", "より"]);
    fireEvent.click(screen.getByRole("button", { name: "より" }));
    expect(take.mock.calls).toEqual([["yori"]]);
  });

  it("keeps the place of a card that was taken, so the others don't move", () => {
    render(<Mat cards={cards} onTake={() => {}} />);
    const places = [...screen.getByRole("group").children];
    expect(places).toHaveLength(3);
    expect(places[1]!.getAttribute("aria-hidden")).toBe("true");
    expect(places[1]!.textContent).toBe("");
  });

  it("takes nothing once there is no one to hand a card to", () => {
    render(<Mat cards={cards} />);
    expect(screen.getAllByRole("button").every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
  });

  it("raises only the card it is told to", () => {
    render(<Mat cards={cards} raised="yori" />);
    expect(screen.getByRole("button", { name: "より" }).getAttribute("data-raised")).toBe("true");
    expect(screen.getByRole("button", { name: "まで" }).getAttribute("data-raised")).toBeNull();
  });

  it("gives nothing away while the cards are face down", () => {
    const { container } = render(<Mat cards={cards} onTake={() => {}} faceDown />);
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(container.textContent).toBe("");
    expect(container.querySelectorAll(".grab-back")).toHaveLength(2);
  });

  it("marks the card that was the wrong one to take", () => {
    render(<Mat cards={cards} raised="yori" missed="made" />);
    expect(screen.getByRole("button", { name: "まで" }).getAttribute("data-missed")).toBe("true");
    expect(screen.getByRole("button", { name: "より" }).getAttribute("data-missed")).toBeNull();
  });

  it("turns the raised card up among face-down ones", () => {
    const { container } = render(<Mat cards={cards} faceDown raised="yori" />);
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["より"]);
    expect(container.querySelectorAll(".grab-back")).toHaveLength(1);
  });
});

describe("Mat in motion", () => {
  const swept = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>(".grab-swept")].map((c) => [c.textContent, c.style.gridArea]);
  const five = ["made", "yori", "tai", "node", "shika"].map((id) => ({ id, pattern: id }));

  it("sweeps a taken card off its own place while the next one is dealt there", () => {
    const { container, rerender } = render(<Mat cards={five} onTake={() => {}} />);
    expect(swept(container)).toEqual([]);
    rerender(<Mat cards={[...five.slice(0, 4), { id: "hoshii", pattern: "ほしい" }]} onTake={() => {}} />);
    expect(swept(container)).toEqual([["shika", "2 / 1"]]);
    expect(container.querySelector(".grab-swept")!.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button", { name: "ほしい" }).style.gridArea).toBe("2 / 1");
  });

  it("clears each swept card once it is gone, and only that one", () => {
    const { container, rerender } = render(<Mat cards={five} />);
    rerender(<Mat cards={[null, null, ...five.slice(2)]} />);
    expect(swept(container)).toEqual([["made", "1 / 1"], ["yori", "1 / 2"]]);
    fireEvent.animationEnd(container.querySelector(".grab-swept")!);
    expect(swept(container)).toEqual([["yori", "1 / 2"]]);
  });

  it("sweeps nothing when the same cards are laid out again or change places", () => {
    const { container, rerender } = render(<Mat cards={five} />);
    rerender(<Mat cards={[...five]} />);
    rerender(<Mat cards={[...five].reverse()} />);
    expect(swept(container)).toEqual([]);
  });

  it("deals the cards at first and turns them once they have been turned over", () => {
    const { rerender } = render(<Mat cards={five} />);
    const mat = screen.getByRole("group");
    expect(mat.getAttribute("data-entrance")).toBe("deal");
    rerender(<Mat cards={five} faceDown />);
    expect(mat.getAttribute("data-entrance")).toBe("turn");
    rerender(<Mat cards={five} />);
    expect(mat.getAttribute("data-entrance")).toBe("turn");
  });
});

describe("MatScreen", () => {
  const parts = { heading: <h1>8 cards to take</h1>, sentence: <p>sentence</p>, mat: <p>mat</p>, panel: <p>panel</p> };
  const order = (container: HTMLElement) => [...container.querySelector(".mat-screen")!.children].map((c) => c.className);

  it("reads heading, Sentence, mat, then the actions under the thumb", () => {
    const { container } = render(<MatScreen {...parts} />);
    expect(order(container)).toEqual(["mat-heading", "mat-sentence", "mat-table", "mat-panel"]);
    expect(container.querySelector(".mat-screen")!.getAttribute("data-typing")).toBeNull();
  });

  it("moves the answer field right under the Sentence while typing, without rebuilding the mat", () => {
    const { container, rerender } = render(<MatScreen {...parts} />);
    const table = container.querySelector(".mat-table");
    rerender(<MatScreen {...parts} typing />);
    expect(order(container)).toEqual(["mat-heading", "mat-sentence", "mat-panel", "mat-table"]);
    expect(container.querySelector(".mat-table")).toBe(table);
    expect(container.querySelector(".mat-screen")!.getAttribute("data-typing")).toBe("true");
  });

  it("puts what waits next beside the mat only when there is something", () => {
    const { container } = render(<MatScreen {...parts} beside={<a href="/reading">Episode 3</a>} />);
    expect(order(container)).toEqual(["mat-heading", "mat-sentence", "mat-table", "mat-beside", "mat-panel"]);
    expect(screen.getByRole("link", { name: "Episode 3" })).toBeTruthy();
  });
});

describe("Rail", () => {
  it("ends with its foot, after the places", () => {
    render(<Rail places={[{ href: "/learn", ja: "習う", name: "Learn" }]} foot={<button type="button">Account</button>} />);
    expect(screen.getByRole("navigation", { name: "Main" }).lastElementChild).toBe(screen.getByRole("button", { name: "Account" }));
  });

  it("uses the app's own link when it is given one", () => {
    render(<Rail places={[{ href: "/learn", ja: "習う", name: "Learn" }]} link={({ href, ...rest }) => <a href={`#${href}`} {...rest} />} />);
    expect(screen.getByRole("link", { name: "Learn" }).getAttribute("href")).toBe("#/learn");
  });

  it("links each place by its English name, marks the current one and says how many wait", () => {
    render(
      <Rail
        places={[
          { href: "/", ja: "今日", name: "Today", count: 8, current: true },
          { href: "/learn", ja: "習う", name: "Learn", count: 0 },
          { href: "/browse", ja: "札箱", name: "Cards" },
        ]}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link").map((a) => [a.getAttribute("href"), a.getAttribute("aria-current")])).toEqual([["/", "page"], ["/learn", null], ["/browse", null]]);
    expect(within(nav).getByRole("link", { name: "Today, 8 waiting" })).toBeTruthy();
    expect(within(nav).getByRole("link", { name: "Learn" }).textContent).toBe("習うLearn");
    expect(within(nav).getByRole("link", { name: "Cards" }).textContent).toBe("札箱Cards");
    expect(within(nav).getByText("今日").lang).toBe("ja");
  });
});

describe("TableScreen", () => {
  it("sets a panel under what is on the table, and none when there is nothing to press", () => {
    const { container, rerender } = render(<TableScreen panel={<button>Next</button>}>A lesson</TableScreen>);
    expect(container.querySelector(".table-body")!.textContent).toBe("A lesson");
    expect(screen.getByRole("button", { name: "Next" }).closest(".mat-panel")).toBeTruthy();
    rerender(<TableScreen>A lesson</TableScreen>);
    expect(container.querySelector(".mat-panel")).toBeNull();
  });
});
