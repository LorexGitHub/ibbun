// why: the stage listens to the page, which needs a DOM; @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FORM_LEAVES_MS, openStage, type Stage } from "../web/box/stage.ts";
import { fakeCanvas } from "./fake-canvas.ts";

const scene = vi.hoisted(() => ({ resize: vi.fn(), point: vi.fn(), push: vi.fn(), stir: vi.fn(), cardUnder: vi.fn((): number | undefined => undefined), look: vi.fn(), leave: vi.fn(), step: vi.fn(), left: vi.fn(() => false), dispose: vi.fn() }));
const createScene = vi.hoisted(() => vi.fn((..._: unknown[]) => scene));
vi.mock("../web/box/scene.ts", () => ({ createScene }));

let frames: FrameRequestCallback[] = [];
let now = 0;
let watched: { element?: Element; changed: () => void; off: boolean };
let formTop = 400;
const opened: Stage[] = [];

const frame = (ms = 16) => {
  now += ms;
  const [next] = frames.splice(0, 1);
  next?.(now);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  fakeCanvas();
  [frames, now, formTop] = [[], 0, 400];
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => frames.push(next));
  vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("innerWidth", 1000);
  vi.stubGlobal("innerHeight", 800);
  vi.stubGlobal("ResizeObserver", class {
    constructor(changed: () => void) {
      watched = { changed, off: false };
    }
    observe = (element: Element) => (watched.element = element);
    disconnect = () => (watched.off = true);
  });
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: vi.fn(async () => []) } });
});
afterEach(() => {
  opened.splice(0).forEach((stage) => stage.close());
  document.body.replaceChildren();
  delete document.documentElement.dataset.mode;
  vi.clearAllMocks();
  scene.left.mockReturnValue(false);
  scene.cardUnder.mockReturnValue(undefined);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const open = async () => {
  const [canvas, host, form] = [document.createElement("canvas"), document.createElement("div"), document.createElement("div")];
  Object.defineProperty(form, "offsetTop", { get: () => formTop });
  document.body.append(host, form);
  const onPick = vi.fn();
  const stage = await openStage(canvas, host, form, onPick);
  opened.push(stage);
  return { canvas, host, form, stage, onPick };
};
const pointer = (kind: string, clientX = 0, clientY = 0) => new PointerEvent(kind, { clientX, clientY, bubbles: true });
const press = (repeat = false) => dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", repeat }));

describe("opening the box behind the form", () => {
  it("waits for the handwriting, then stands the canvas behind the form", async () => {
    const { canvas, host, form } = await open();
    expect(vi.mocked(document.fonts.load).mock.calls[0]).toEqual(['600 60px "Klee One"', expect.stringContaining("ながらまで")]);
    expect(host.contains(canvas)).toBe(true);
    expect(watched.element).toBe(form);
    expect(scene.resize.mock.calls).toEqual([[1000, 800, 0.25]]);
    expect(createScene).toHaveBeenCalledWith(canvas, expect.objectContaining({ card: "rgb(10,20,30)" }), false, false);
  });

  it("opens anyway when the handwriting does not come in time", async () => {
    vi.mocked(document.fonts.load).mockReturnValue(new Promise(() => {}));
    const opening = open();
    await vi.advanceTimersByTimeAsync(3499);
    expect(createScene).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await opening;
    expect(createScene).toHaveBeenCalledOnce();
  });

  it("knows a dark look and an upright screen", async () => {
    document.documentElement.dataset.mode = "dark";
    vi.stubGlobal("innerWidth", 799);
    await open();
    expect(createScene.mock.calls[0]!.slice(2)).toEqual([true, true]);
    vi.stubGlobal("innerWidth", 800);
    await open();
    expect(createScene.mock.calls[1]!.slice(2)).toEqual([true, false]);
  });

  it("makes room again when the window or the form changes, and never less than a tenth", async () => {
    await open();
    formTop = 320;
    watched.changed();
    expect(scene.resize).toHaveBeenLastCalledWith(1000, 800, 0.2);
    formTop = -50;
    dispatchEvent(new Event("resize"));
    expect(scene.resize).toHaveBeenLastCalledWith(1000, 800, 0.1);
  });

  it("steps by the time that passed, and by no more than a twentieth of a second", async () => {
    await open();
    frame(16);
    frame(20);
    frame(900);
    expect(scene.step.mock.calls.map(([seconds]) => seconds)).toEqual([0.016, 0.02, 0.05]);
  });

  it("follows the pointer, and turns the ring only while the Learner drags it", async () => {
    const { host } = await open();
    dispatchEvent(pointer("pointermove", 750, 200));
    expect(scene.point).toHaveBeenLastCalledWith(0.5, -0.5);
    expect(scene.push).not.toHaveBeenCalled();
    host.dispatchEvent(pointer("pointerdown", 100));
    dispatchEvent(pointer("pointermove", 120));
    dispatchEvent(pointer("pointermove", 110));
    expect(scene.push.mock.calls.map(([speed]) => speed)).toEqual([expect.closeTo(0.9), expect.closeTo(-0.45)]);
    for (const end of ["pointerup", "pointercancel"]) {
      dispatchEvent(pointer(end));
      dispatchEvent(pointer("pointermove", 300));
      expect(scene.push).toHaveBeenCalledTimes(2);
      host.dispatchEvent(pointer("pointerdown", 100));
    }
  });

  it("picks the card under a tap or nothing beside the cards, and does not pick after a drag", async () => {
    const { host, onPick } = await open();
    const tap = (from: number, to = from) => {
      host.dispatchEvent(pointer("pointerdown", from, 200));
      host.dispatchEvent(new MouseEvent("click", { clientX: to, clientY: 200, bubbles: true }));
    };
    tap(750);
    expect(scene.cardUnder).toHaveBeenLastCalledWith(0.5, -0.5);
    expect(onPick.mock.calls).toEqual([[undefined]]);
    onPick.mockClear();
    scene.cardUnder.mockReturnValue(0);
    tap(750, 759);
    expect(onPick).not.toHaveBeenCalled();
    tap(750, 758);
    expect(onPick.mock.calls).toEqual([[0]]);
  });

  it("shows by the pointer what can be pressed", async () => {
    const { host } = await open();
    scene.cardUnder.mockReturnValue(3);
    host.dispatchEvent(pointer("pointermove", 100));
    expect(host.style.cursor).toBe("pointer");
    dispatchEvent(pointer("pointermove", 100));
    expect(host.style.cursor).toBe("");
    host.dispatchEvent(pointer("pointermove", 100));
    scene.cardUnder.mockReturnValue(undefined);
    host.dispatchEvent(pointer("pointermove", 100));
    expect(host.style.cursor).toBe("");
  });

  it("looks at a card and away from it", async () => {
    const { stage } = await open();
    stage.look(4);
    stage.look(undefined);
    expect(scene.look.mock.calls).toEqual([[4], [undefined]]);
  });

  it("stirs the ring for a letter", async () => {
    (await open()).stage.stir();
    expect(scene.stir).toHaveBeenCalledOnce();
  });
});

describe("a device that is too slow", () => {
  const drawFor = (frameMs: number, frameCount: number) => {
    for (let i = 0; i < frameCount; i++) frame(frameMs);
  };

  it("gives the box up after a second and a half with fewer than 15 frames", async () => {
    const { canvas } = await open();
    drawFor(125, 11);
    expect(scene.dispose).not.toHaveBeenCalled();
    drawFor(125, 1);
    expect(scene.dispose).toHaveBeenCalledOnce();
    expect(canvas.isConnected).toBe(false);
  });

  it("keeps it at 15 frames, and does not judge again", async () => {
    await open();
    drawFor(100, 15);
    drawFor(5000, 3);
    expect(scene.dispose).not.toHaveBeenCalled();
  });

  it("does not mind one long gap, as while the tab is in the background", async () => {
    await open();
    drawFor(20, 5);
    drawFor(60_000, 1);
    drawFor(20, 80);
    expect(scene.dispose).not.toHaveBeenCalled();
  });

  it("does not give up on the way out", async () => {
    const { stage } = await open();
    stage.leave(() => {});
    drawFor(200, 12);
    expect(scene.dispose).not.toHaveBeenCalled();
  });
});

describe("the way out", () => {
  const leaving = async () => {
    const box = await open();
    const arrive = vi.fn();
    box.stage.leave(arrive);
    return { ...box, arrive };
  };

  it("lifts the canvas over the page and goes on once the form has left, while the box still plays", async () => {
    const { canvas, arrive, stage } = await leaving();
    expect(canvas.parentElement).toBe(document.body);
    expect(canvas.classList.contains("box-leaving")).toBe(true);
    expect(scene.leave).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(FORM_LEAVES_MS - 1);
    expect(arrive).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(arrive).toHaveBeenCalledOnce();
    stage.close();
    expect(canvas.isConnected).toBe(true);
    scene.left.mockReturnValue(true);
    frame();
    expect(canvas.isConnected).toBe(false);
    expect(scene.dispose).toHaveBeenCalledOnce();
    expect(watched.off).toBe(true);
    expect(frames).toEqual([]);
    vi.advanceTimersByTime(10_000);
    expect(arrive).toHaveBeenCalledOnce();
    expect(scene.dispose).toHaveBeenCalledOnce();
  });

  it.each([
    ["a key", () => press()],
    ["a tap", () => document.body.dispatchEvent(pointer("pointerdown"))],
  ])("ends at once on %s", async (_, act) => {
    const { canvas, arrive } = await leaving();
    act();
    expect(arrive).toHaveBeenCalledOnce();
    expect(canvas.isConnected).toBe(false);
    act();
    vi.advanceTimersByTime(10_000);
    expect(arrive).toHaveBeenCalledOnce();
    expect(scene.dispose).toHaveBeenCalledOnce();
  });

  it("does not take the held Enter key that sent the form for a second press", async () => {
    const { arrive } = await leaving();
    press(true);
    expect(arrive).not.toHaveBeenCalled();
  });

  it("takes no key for a press before the form is sent", async () => {
    const { canvas } = await open();
    press();
    expect(canvas.isConnected).toBe(true);
  });

  it("goes on when the graphics card gives up", async () => {
    const { canvas, arrive } = await leaving();
    canvas.dispatchEvent(new Event("webglcontextlost"));
    expect(arrive).toHaveBeenCalledOnce();
    expect(canvas.isConnected).toBe(false);
  });

  it("ends by itself when the page draws no frames", async () => {
    const { canvas, arrive } = await leaving();
    vi.advanceTimersByTime(2999);
    expect(canvas.isConnected).toBe(true);
    vi.advanceTimersByTime(1);
    expect(canvas.isConnected).toBe(false);
    expect(arrive).toHaveBeenCalledOnce();
  });

  it("keeps its size while it leaves", async () => {
    await leaving();
    scene.resize.mockClear();
    dispatchEvent(new Event("resize"));
    expect(scene.resize).not.toHaveBeenCalled();
  });

  it("is called off when the Learner leaves the form before it", async () => {
    const { canvas, arrive, stage } = await leaving();
    stage.close();
    vi.advanceTimersByTime(10_000);
    expect(arrive).not.toHaveBeenCalled();
    expect(canvas.isConnected).toBe(false);
  });
});
