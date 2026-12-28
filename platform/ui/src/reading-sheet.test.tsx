// why: @vitest-environment happy-dom renders React
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { centreInSheet, ReadingSheet, SheetPanel, SheetScreen, Switch, TextButton, useUpright } from "./index.ts";

const SIZES = ["scrollWidth", "clientWidth", "scrollHeight", "clientHeight"] as const;
const original = Object.fromEntries(SIZES.map((key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key) ?? Object.getOwnPropertyDescriptor(Element.prototype, key)!]));
const sized = (sizes: Record<(typeof SIZES)[number], number>) => {
  for (const key of SIZES) Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => sizes[key] });
};

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const key of SIZES) Object.defineProperty(HTMLElement.prototype, key, original[key]!);
});

const long = { scrollWidth: 1000, clientWidth: 400, scrollHeight: 2300, clientHeight: 300 };
const sheet = () => screen.getByRole("region", { name: "朝" });
const show = (upright = true, onEnd = vi.fn()) => {
  const view = (now: boolean) => <ReadingSheet label="朝" upright={now} onEnd={onEnd}>パン</ReadingSheet>;
  const { rerender } = render(view(upright));
  return { onEnd, turn: (now: boolean) => rerender(view(now)) };
};
const scrollTo = (place: { left?: number; top?: number }) => {
  const el = sheet();
  if (place.left !== undefined) el.scrollLeft = place.left;
  if (place.top !== undefined) el.scrollTop = place.top;
  fireEvent.scroll(el);
};

describe("ReadingSheet", () => {
  it("is a named region the keyboard can scroll, and says which way it is set", () => {
    const { turn } = show();
    expect(sheet().tabIndex).toBe(0);
    expect(sheet().textContent).toBe("パン");
    expect(sheet().dataset.upright).toBe("true");
    turn(false);
    expect(sheet().dataset.upright).toBe("false");
  });

  it("reports the end once an upright text is read to its left edge, and only once", () => {
    sized(long);
    const { onEnd } = show();
    expect(onEnd).not.toHaveBeenCalled();
    scrollTo({ left: -575 });
    expect(onEnd).not.toHaveBeenCalled();
    scrollTo({ left: -576 });
    expect(onEnd).toHaveBeenCalledTimes(1);
    scrollTo({ left: -600 });
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("reports the end of a sideways text at its foot", () => {
    sized(long);
    const { onEnd } = show(false);
    scrollTo({ top: 1975 });
    expect(onEnd).not.toHaveBeenCalled();
    scrollTo({ top: 1976 });
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("reports the end at once when the whole text fits", () => {
    sized({ ...long, scrollWidth: 400 });
    expect(show().onEnd).toHaveBeenCalledTimes(1);
  });

  it("keeps the place when it is turned, both ways", () => {
    sized(long);
    const { turn } = show();
    scrollTo({ left: -300 });
    turn(false);
    expect([sheet().scrollLeft, sheet().scrollTop]).toEqual([0, 1000]);
    fireEvent.scroll(sheet());
    turn(true);
    expect([sheet().scrollLeft, sheet().scrollTop]).toEqual([-300, 0]);
  });

  it("needs nobody to hear about the end", () => {
    sized({ ...long, scrollWidth: 400 });
    expect(() => render(<ReadingSheet label="朝" upright>パン</ReadingSheet>)).not.toThrow();
  });

  it("starts at the beginning when there was nothing to scroll", () => {
    sized({ ...long, scrollWidth: 400 });
    const { turn } = show();
    turn(false);
    expect(sheet().scrollTop).toBe(0);
  });

  const wheel = (init: WheelEventInit) => {
    const event = new WheelEvent("wheel", { cancelable: true, bubbles: true });
    for (const [key, value] of Object.entries({ deltaX: 0, deltaY: 0, ctrlKey: false, ...init })) Object.defineProperty(event, key, { value });
    sheet().dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("turns the mouse wheel into reading on, leftwards, while the text is upright", () => {
    sized(long);
    const { turn } = show();
    expect(wheel({ deltaY: 120 })).toBe(true);
    expect(sheet().scrollLeft).toBe(-120);
    expect(wheel({ deltaY: -20 })).toBe(true);
    expect(sheet().scrollLeft).toBe(-100);
    turn(false);
    expect(wheel({ deltaY: 120 })).toBe(false);
  });

  it("leaves a sideways swipe and a pinch to the browser", () => {
    sized(long);
    show();
    expect(wheel({ deltaX: 30, deltaY: 30 })).toBe(false);
    expect(wheel({ deltaY: 120, ctrlKey: true })).toBe(false);
    expect(sheet().scrollLeft === 0).toBe(true);
  });
});

describe("centreInSheet", () => {
  const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height }) as DOMRect;

  it.each([[false, "smooth"], [true, "auto"]] as const)("scrolls the sheet alone until the word is in its middle (reduced motion: %s)", (matches, behavior) => {
    vi.stubGlobal("matchMedia", () => ({ matches }));
    render(<ReadingSheet label="朝" upright onEnd={() => {}}><b>語</b></ReadingSheet>);
    const word = screen.getByText("語");
    sheet().getBoundingClientRect = () => box(100, 50, 400, 300);
    word.getBoundingClientRect = () => box(40, 60, 20, 40);
    const scrollBy = vi.fn();
    sheet().scrollBy = scrollBy;
    centreInSheet(word);
    expect(scrollBy).toHaveBeenCalledWith({ left: -250, top: -120, behavior });
  });
});

describe("useUpright", () => {
  const setting = () => renderHook(() => useUpright()).result;

  it("sets a text upright until the reader turns it, and remembers that", () => {
    const first = setting();
    expect(first.current[0]).toBe(true);
    act(() => first.current[1](false));
    expect(first.current[0]).toBe(false);
    expect(setting().current[0]).toBe(false);
    act(() => first.current[1](true));
    expect(setting().current[0]).toBe(true);
  });

  it("still turns where nothing can be stored", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
    const setTo = setting();
    expect(setTo.current[0]).toBe(true);
    act(() => setTo.current[1](false));
    expect(setTo.current[0]).toBe(false);
  });
});

describe("TextButton", () => {
  it("is a button that can break over two columns, pressed by a tap, Enter or Space and no other key", () => {
    const press = vi.fn();
    render(<TextButton onPress={press} className="word" data-at="7">雨</TextButton>);
    const button = screen.getByRole("button", { name: "雨" });
    expect([button.tagName, button.tabIndex, button.className, button.dataset.at]).toEqual(["SPAN", 0, "word", "7"]);
    fireEvent.click(button);
    expect(press).toHaveBeenCalledTimes(1);
    expect(fireEvent.keyDown(button, { key: "Enter" })).toBe(false);
    expect(fireEvent.keyDown(button, { key: " " })).toBe(false);
    expect(press).toHaveBeenCalledTimes(3);
    expect(fireEvent.keyDown(button, { key: "a" })).toBe(true);
    expect(press).toHaveBeenCalledTimes(3);
  });
});

describe("Switch", () => {
  it.each([true, false])("says whether it is on and asks for the other (on: %s)", (on) => {
    const flip = vi.fn();
    render(<Switch label="Upright" on={on} onFlip={flip} />);
    const button = screen.getByRole("switch", { name: "Upright" });
    expect(button.getAttribute("aria-checked")).toBe(`${on}`);
    fireEvent.click(button);
    expect(flip).toHaveBeenCalledWith(!on);
  });
});

describe("SheetPanel", () => {
  it("keeps what ends the text under the part that scrolls", () => {
    render(<SheetPanel done={<button>Done</button>}><p>cards</p></SheetPanel>);
    expect(screen.getByText("cards").closest(".sheet-aside")!.contains(screen.getByRole("button", { name: "Done" }))).toBe(false);
  });
});

describe("SheetScreen", () => {
  it("lays the text beside its panel", () => {
    const { container } = render(<SheetScreen sheet={<p>text</p>} panel={<p>card</p>} />);
    expect(container.querySelector(".sheet-place")!.textContent).toBe("text");
    expect(container.querySelector(".mat-panel")!.textContent).toBe("card");
  });
});
