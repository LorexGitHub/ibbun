import { PATTERNS } from "./art.ts";
import { createScene, type BoxScene } from "./scene.ts";
import { readPaint } from "./textures.ts";

export const FORM_LEAVES_MS = 350;
const FONTS_WAIT_MS = 3500;
const LONGEST_WAY_OUT_MS = 3000;
const LONGEST_FRAME_S = 0.05;
const LEAST_CLEAR = 0.1;
const TRIED_FOR_MS = 1500;
const LONGEST_COUNTED_MS = 250;
const FEWEST_FRAMES = 15;

export type Stage = { stir: () => void; leave: (arrive: () => void) => void; close: () => void };

const fontsReady = () =>
  Promise.race([document.fonts.load('600 60px "Klee One"', PATTERNS.flat().join("")), new Promise((done) => setTimeout(done, FONTS_WAIT_MS))]);

const paceGuard = () => {
  let [spent, drawn] = [0, 0];
  return (tookMs: number) => {
    if (spent >= TRIED_FOR_MS) return false;
    // why: building the shaders and a tab in the background both make one long gap that says nothing about the pace.
    spent += Math.min(LONGEST_COUNTED_MS, tookMs);
    drawn += 1;
    return spent >= TRIED_FOR_MS && drawn < FEWEST_FRAMES;
  };
};

const turnByHand = (scene: Pick<BoxScene, "point" | "push">, host: HTMLElement, signal: AbortSignal) => {
  let dragged: number | undefined;
  const turnWith = (event: PointerEvent) => {
    scene.point((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
    if (dragged === undefined) return;
    scene.push((event.clientX - dragged) * 0.045);
    dragged = event.clientX;
  };
  addEventListener("pointermove", turnWith, { signal });
  host.addEventListener("pointerdown", (event) => (dragged = event.clientX), { signal });
  for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => (dragged = undefined), { signal });
};

export const openStage = async (canvas: HTMLCanvasElement, host: HTMLElement, form: HTMLElement): Promise<Stage> => {
  await fontsReady();
  const scene = createScene(canvas, readPaint(host), document.documentElement.dataset.mode === "dark", innerHeight > innerWidth);
  const listening = new AbortController();
  const { signal } = listening;
  const tooSlow = paceGuard();
  let onward: (() => void) | undefined;
  let [frame, last] = [0, performance.now()];
  let at: "form" | "leaving" | "arrived" = "form";
  const timers: ReturnType<typeof setTimeout>[] = [];

  const measure = () => {
    if (at !== "form") return;
    scene.resize(innerWidth, innerHeight, Math.max(LEAST_CLEAR, form.getBoundingClientRect().top / 2 / innerHeight));
  };
  const resized = new ResizeObserver(measure);

  const stop = () => {
    cancelAnimationFrame(frame);
    timers.forEach(clearTimeout);
    listening.abort();
    resized.disconnect();
    scene.dispose();
    canvas.remove();
  };

  const arrive = () => {
    if (at !== "leaving") return;
    at = "arrived";
    onward!();
  };

  const hurry = () => {
    stop();
    arrive();
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const tookMs = now - last;
    last = now;
    scene.step(Math.min(LONGEST_FRAME_S, tookMs / 1000));
    if (scene.left() || (at === "form" && tooSlow(tookMs))) stop();
  };

  canvas.addEventListener("webglcontextlost", hurry, { signal });
  addEventListener("resize", measure, { signal });
  turnByHand(scene, host, signal);
  measure();
  resized.observe(form);
  host.append(canvas);
  frame = requestAnimationFrame(draw);

  return {
    stir: () => scene.stir(),
    leave: (go) => {
      [at, onward] = ["leaving", go];
      scene.leave();
      canvas.classList.add("box-leaving");
      document.body.append(canvas);
      addEventListener("pointerdown", hurry, { signal, capture: true });
      addEventListener("keydown", (event) => !event.repeat && hurry(), { signal, capture: true });
      timers.push(setTimeout(arrive, FORM_LEAVES_MS), setTimeout(stop, LONGEST_WAY_OUT_MS));
    },
    close: () => {
      if (at !== "arrived") stop();
    },
  };
};
