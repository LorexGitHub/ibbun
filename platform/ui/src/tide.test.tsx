// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { Layout, Screen, useSwell, type Water } from "./index.ts";
import { BAND_QUERY, seaPath, step, waves } from "./sea.ts";
import { useBand } from "./tide.tsx";

/** Frames run only when the test says so. */
let frames: FrameRequestCallback[] = [];
const frame = (now = 1000) =>
  act(() => {
    const due = frames;
    frames = [];
    due.forEach((f) => f(now));
  });

/** Where things are on the page: a box per selector, everything else has no size. */
let boxes: [string, Partial<DOMRect>][] = [];
const place = (selector: string, box: Partial<DOMRect>) => (boxes = [...boxes.filter(([s]) => s !== selector), [selector, box]]);

/** Which media the window matches: reduced motion by default, the band when asked. */
let band = false;
const motion = (reduced: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === BAND_QUERY ? band : reduced, addEventListener: () => {}, removeEventListener: () => {} }));

beforeEach(() => {
  frames = [];
  boxes = [];
  band = false;
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
  vi.stubGlobal("innerWidth", 320);
  vi.stubGlobal("innerHeight", 1000);
  motion(true);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const hit = boxes.find(([selector]) => this.matches(selector));
    const box = { left: 0, top: 0, width: 0, height: 0, ...hit?.[1] };
    return { ...box, right: box.left + box.width, bottom: box.top + box.height } as DOMRect;
  });
  place(".app-main", { top: 0, height: 1000, width: 320 });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const front = (c: HTMLElement) => c.querySelector(".tide-front")!.getAttribute("d")!;
/** The front wave's heights, left to right. */
const heights = (c: HTMLElement) => front(c).split(" L").slice(1, -1).map((p) => Number(p.split(" ")[1]));
/** Where the front wave meets the left edge. */
const surface = (c: HTMLElement) => heights(c)[0]!;
/** How far the front wave swings from its lowest to its highest point. */
const spread = (c: HTMLElement) => Math.max(...heights(c)) - Math.min(...heights(c));
const page = (water?: Water, extra?: React.ReactNode) => (
  <Layout>{water ? <Screen water={water} sky={<h1>Reviews</h1>} surface={<b>18</b>} seabed={<button>Start</button>} /> : <h1>Credits</h1>}{extra}</Layout>
);

describe("the sea", () => {
  it("lies behind the app as one drawing, hidden from assistive technology, and keeps living across screens", () => {
    const { container, rerender } = render(page({ low: 0.2, high: 0.6, at: 1 }));
    const sea = container.querySelector("svg.tide-sea")!;
    expect(sea.getAttribute("aria-hidden")).toBe("true");
    rerender(page());
    expect(container.querySelectorAll("svg.tide-sea")).toHaveLength(1);
    expect(container.querySelector("svg.tide-sea")).toBe(sea);
  });

  it("sets the water from the screen's number and draws it across the window", () => {
    const { container } = render(page({ low: 0.2, high: 0.6, at: 1 }));
    frame();
    expect(front(container)).toMatch(/^M0 1000 L0 400\.0 L16 400\.0 .* L320 1000 Z$/);
    expect(container.querySelector(".tide-sea")!.getAttribute("viewBox")).toBe("0 0 320 1000");
    expect(container.querySelector(".tide-back")!.getAttribute("d")).toContain("L0 390.0");
    expect(document.documentElement.style.getPropertyValue("--tide-y")).toBe("400px");
  });

  it("keeps the surface below the sky's content and above the seabed's", () => {
    place("[data-tide=sky]", { top: 0, height: 700 });
    const { container } = render(page({ low: 0.2, high: 0.6, at: 1 }));
    frame();
    expect(surface(container)).toBe(734);
    boxes = boxes.filter(([s]) => s !== "[data-tide=sky]");
    place("[data-tide=seabed]", { top: 300, height: 100 });
    frame();
    expect(surface(container)).toBe(286);
  });

  it("counts even a hairline of content", () => {
    place("[data-tide=sky]", { top: 699, height: 1 });
    const { container } = render(page({ low: 0.2, high: 0.6, at: 1 }));
    frame();
    expect(surface(container)).toBe(734);
  });

  it("counts a screen that has not taken up the zones as the sky", () => {
    place(".app-main", { top: 0, height: 900 });
    const { container } = render(page());
    frame();
    expect(surface(container)).toBe(934);
  });

  it("stops drawing when the app goes", () => {
    const { unmount } = render(page());
    unmount();
    expect(frames).toEqual([]);
  });
});

describe("motion", () => {
  it("eases the level and the waves move, unless the Learner asked for reduced motion", () => {
    motion(false);
    const { container } = render(page({ low: 0.2, high: 0.6, at: 1 }));
    frame(0);
    const first = surface(container);
    expect(first).toBeGreaterThan(900);
    for (let i = 0; i < 400; i++) frame(i * 16);
    expect(surface(container)).toBeLessThan(430);
    expect(new Set(heights(container)).size).toBeGreaterThan(1);
  });

  it("draws the waves at the frame's time in seconds", () => {
    motion(false);
    const water = { low: 0.2, high: 0.6, at: 1 };
    const { container } = render(page(water));
    frame(2500);
    const sea = step({ level: 0, y: null, amp: 0, kick: 0 }, { water, measure: { top: 0, height: 1000, sky: null, floor: null, band: false }, reduced: false });
    expect(front(container)).toBe(seaPath(waves(sea.y!, sea.amp, 2.5, 320).front, 320, 1000));
  });

  it("tells type that rides the surface where the wave is near the left edge, as it moves", () => {
    motion(false);
    const { container } = render(page({ low: 0.2, high: 0.6, at: 1 }));
    for (let i = 0; i < 50; i++) frame(i * 16);
    const nearLeft = heights(container)[2]!;
    expect(nearLeft).not.toBe(heights(container)[0]);
    const tideY = document.documentElement.style.getPropertyValue("--tide-y");
    expect(tideY).toMatch(/px$/);
    expect(parseFloat(tideY)).toBeCloseTo(nearLeft, 1);
  });

  it("sends a swell when a screen asks, as a correct answer does", () => {
    motion(false);
    const Answer = () => <button onClick={useSwell()}>Correct</button>;
    const { container } = render(page({ still: 0.3 }, <Answer />));
    for (let i = 0; i < 300; i++) frame(i * 16);
    const calm = spread(container);
    fireEvent.click(screen.getByRole("button", { name: "Correct" }));
    for (let i = 300; i < 330; i++) frame(i * 16);
    expect(spread(container)).toBeGreaterThan(calm * 3);
  });

  it("calms to still water when the screen with a number leaves", () => {
    motion(false);
    const { container, rerender } = render(page({ low: 0.2, high: 0.6, at: 0.5 }));
    for (let i = 0; i < 300; i++) frame(i * 16);
    expect(spread(container)).toBeGreaterThan(6);
    rerender(page());
    for (let i = 300; i < 700; i++) frame(i * 16);
    expect(spread(container)).toBeLessThan(4);
  });
});

describe("Screen", () => {
  it("puts what you read in the sky, what you act on in the seabed, and its tides on the zones", () => {
    const { container } = render(page({ low: 0.2, high: 0.6, at: 0.5 }));
    const zones = container.querySelector<HTMLElement>(".tide-screen")!;
    expect(zones.style.getPropertyValue("--tide-low")).toBe("0.2");
    expect(zones.style.getPropertyValue("--tide-high")).toBe("0.6");
    expect(container.querySelector(".tide-sky")!.textContent).toBe("Reviews");
    expect(container.querySelector(".tide-seabed")!.textContent).toBe("Start");
  });

  it("holds still water at one level for both tides", () => {
    const { container } = render(page({ still: 0.3 }));
    const zones = container.querySelector<HTMLElement>(".tide-screen")!;
    expect(zones.style.getPropertyValue("--tide-low")).toBe("0.3");
    expect(zones.style.getPropertyValue("--tide-high")).toBe("0.3");
  });

  it("prints display type twice, dry and wet, clips each to its side of the surface every frame, and reads it out once", () => {
    const { container } = render(page({ low: 0.2, high: 0.6, at: 1 }));
    const dry = container.querySelector<HTMLElement>(".tide-surface.tide-dry")!;
    const wet = container.querySelector<HTMLElement>(".tide-surface.tide-wet")!;
    expect(dry.textContent).toBe("18");
    expect(wet.textContent).toBe("18");
    expect(dry.hasAttribute("aria-hidden")).toBe(false);
    expect(wet.getAttribute("aria-hidden")).toBe("true");
    expect(wet.inert).toBe(true);
    frame();
    expect(dry.style.clipPath).toMatch(/^polygon\(0px 400\.0px, 16px 400\.0px, .*, 336px -2000px, 0px -2000px\)$/);
    expect(wet.style.clipPath).toMatch(/^polygon\(0px 400\.0px, 16px 400\.0px, .*, 336px 3000px, 0px 3000px\)$/);
  });

  it("leaves the surface out when the screen has no display type", () => {
    const { container } = render(
      <Layout>
        <Screen water={{ still: 0.3 }} sky={<h1>Settings</h1>} />
      </Layout>,
    );
    expect(container.querySelector(".tide-surface")).toBeNull();
  });
});

describe("the band", () => {
  const phone = (extra?: React.ReactNode) => (
    <Layout>
      <Screen water={{ low: 0.2, high: 0.6, at: 1 }} sky={<h1>Reviews</h1>} surface={<b>18</b>} seabed={<button>Start</button>} secondary={<button>Skip</button>} />
      {extra}
    </Layout>
  );

  it("prints the number once, as plain ink type in the sky, and leaves the sea no copy to clip", () => {
    band = true;
    const { container } = render(phone());
    expect(container.querySelector(".tide-sky .tide-number")!.textContent).toBe("18");
    expect(container.querySelector(".tide-surface")).toBeNull();
    expect(container.querySelector(".tide-wet")).toBeNull();
    expect(screen.getAllByText("18")).toHaveLength(1);
  });

  it("keeps one primary action in the band and moves the rest into the sky", () => {
    band = true;
    const { container } = render(phone());
    expect(container.querySelector(".tide-seabed")!.textContent).toBe("Start");
    expect(container.querySelector(".tide-sky")!.textContent).toContain("Skip");
  });

  it("keeps the rest of the actions in the seabed when the window is roomy", () => {
    const { container } = render(phone());
    expect(container.querySelector(".tide-seabed")!.textContent).toBe("StartSkip");
    expect(container.querySelector(".tide-sky")!.textContent).toBe("Reviews");
    expect(container.querySelectorAll(".tide-surface")).toHaveLength(2);
  });

  it("draws the surface on the band's top edge, the stage's bottom, whatever the number says", () => {
    band = true;
    place(".app-main", { top: 0, height: 700 });
    const { container } = render(phone());
    frame();
    expect(surface(container)).toBe(700);
  });

  it("follows the window across the line, in either direction", () => {
    let listen: () => void = () => {};
    vi.stubGlobal("matchMedia", (query: string) => ({
      get matches() {
        return query === BAND_QUERY ? band : true;
      },
      addEventListener: (_: string, f: () => void) => (listen = f),
      removeEventListener: () => {},
    }));
    const { container } = render(phone());
    expect(container.querySelectorAll(".tide-surface")).toHaveLength(2);
    band = true;
    act(() => listen());
    expect(container.querySelectorAll(".tide-surface")).toHaveLength(0);
    expect(container.querySelector(".tide-number")).not.toBeNull();
    band = false;
    act(() => listen());
    expect(container.querySelector(".tide-number")).toBeNull();
  });
});

describe("the band on the server", () => {
  it("is off in the first render, whatever the window will turn out to be, and on once the browser answers", () => {
    band = true;
    const Probe = () => <p>{String(useBand())}</p>;
    expect(renderToString(<Probe />)).toContain("false");
    render(<Probe />);
    expect(screen.getByText("true")).toBeTruthy();
  });
});
