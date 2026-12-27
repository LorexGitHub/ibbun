// why: @vitest-environment happy-dom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { path, useFlight } from "./flight.ts";

const box = (x: number, y: number, width: number, height: number) => new DOMRect(x, y, width, height);
const [CARD, GAP] = [box(100, 400, 60, 80), box(500, 100, 20, 40)];

describe("the path of a taken card", () => {
  const frames = path(CARD, GAP);

  test("starts at rest on the mat", () => expect(frames[0]).toEqual({ transform: "none", opacity: 1 }));

  test("is lifted first", () => expect(frames[1]).toEqual({ offset: 0.36, transform: "translate(38px, -58px) scale(1.1)", opacity: 1 }));

  test("ends on the middle of the gap, at the gap's height", () => expect(frames[2]).toMatchObject({ transform: "translate(380px, -320px) scale(0.5)" }));
});

describe("the flight", () => {
  const flight = { onfinish: () => {}, cancel: vi.fn() };
  const animate = vi.fn((_frames: Keyframe[], _timing: KeyframeAnimationOptions) => flight);
  const own = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  const motion = (reduced: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced && query === "(prefers-reduced-motion: reduce)" }));

  beforeEach(() => {
    vi.clearAllMocks();
    motion(false);
    Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animate });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.className === "gap") return GAP;
      return this.className === "grab" ? CARD : box(0, 0, 0, 0);
    });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (own) Object.defineProperty(Element.prototype, "animate", own);
    else Reflect.deleteProperty(Element.prototype, "animate");
  });

  const Screen = ({ flying, typed = false, card = "grab", gap = "gap" }: { flying: boolean; typed?: boolean; card?: string; gap?: string }) => {
    const { screen, landed } = useFlight(flying, typed);
    return (
      <div ref={screen}>
        <i className={card} data-raised="true" />
        <i className={gap} />
        <p>{landed ? "landed" : "on its way"}</p>
      </div>
    );
  };
  const said = (container: HTMLElement) => container.querySelector("p")!.textContent;

  test("does not begin before the card is taken", () => {
    const { container } = render(<Screen flying={false} />);
    expect(animate).not.toHaveBeenCalled();
    expect(said(container)).toBe("on its way");
  });

  test("takes the raised card to the gap, and has landed when it is over", () => {
    const { container } = render(<Screen flying />);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0]).toEqual([path(CARD, GAP), { duration: 540, easing: "cubic-bezier(0.65, 0, 0.2, 1)", fill: "both", delay: 0 }]);
    expect(said(container)).toBe("on its way");
    act(() => flight.onfinish());
    expect(said(container)).toBe("landed");
  });

  test("waits for a face-down card to turn first", () => {
    render(<Screen flying typed />);
    expect(animate.mock.calls[0]![1].delay).toBe(260);
  });

  test("ends with the screen", () => {
    render(<Screen flying />).unmount();
    expect(flight.cancel).toHaveBeenCalledTimes(1);
  });

  test("is skipped under reduced motion, and where there is no card, no gap or no size", () => {
    for (const screen of [<Screen flying card="none" />, <Screen flying gap="none" />]) {
      expect(said(render(screen).container)).toBe("landed");
      cleanup();
    }
    motion(true);
    expect(said(render(<Screen flying />).container)).toBe("landed");
    cleanup();
    motion(false);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(box(0, 0, 0, 0));
    expect(said(render(<Screen flying />).container)).toBe("landed");
    expect(animate).not.toHaveBeenCalled();
  });
});
