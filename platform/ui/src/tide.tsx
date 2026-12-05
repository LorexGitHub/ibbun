import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { BAND_QUERY, clipPolygon, seaPath, STILL, step, STEP, swell, waves, type Measure, type Sea as SeaState, type Water } from "./sea.ts";

/** The one sea of the app (ADR 0024). Screens set its water and send swells; the frame loop moves it. The Sea is drawn only inside Layout, whose main is the stage. */
type Tide = { water: Water; sea: SeaState };

const newTide = (): Tide => ({ water: STILL, sea: { level: 0, y: null, amp: 0, kick: 0 } });

const TideContext = createContext<Tide>(newTide());

/** Holds the sea for everything inside it; Layout puts it around the whole app so the sea outlives any screen. */
export const TideProvider = ({ children }: { children: ReactNode }) => {
  const [tide] = useState(newTide);
  return <TideContext.Provider value={tide}>{children}</TideContext.Provider>;
};

/** Sets the water while the screen is up; when it leaves, the sea goes back to still water. */
export const useWater = (water: Water) => {
  const tide = useContext(TideContext);
  const key = JSON.stringify(water);
  useEffect(() => {
    tide.water = JSON.parse(key) as Water;
    return () => {
      tide.water = STILL;
    };
  }, [tide, key]);
};

/** A correct answer sends a swell along the surface. */
export const useSwell = () => {
  const tide = useContext(TideContext);
  return useCallback(() => {
    tide.sea = swell(tide.sea);
  }, [tide]);
};

/** Content that has some size on the page. */
const sized = (doc: Document, selector: string) =>
  [...doc.querySelectorAll(selector)].filter((el) => !el.querySelector(".tide-screen")).map((el) => el.getBoundingClientRect()).filter((box) => box.height > 0);

/** Whether the sea is a band at the bottom: the window is short or a phone in portrait. Follows the window as it resizes or turns. */
export const useBand = () =>
  useSyncExternalStore(
    (notify) => {
      const query = matchMedia(BAND_QUERY);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => matchMedia(BAND_QUERY).matches,
    () => false,
  );

/** The stage is the screen's area; the sky is the top line and any screen that has not taken up the zones, the seabed is the screen's actions, the dock and the footer. */
const measure = (doc: Document, band: boolean): Measure => {
  const stage = doc.querySelector(".app-main")!.getBoundingClientRect();
  const sky = sized(doc, "[data-tide=sky]").map((box) => box.bottom);
  const floor = sized(doc, "[data-tide=seabed]").map((box) => box.top);
  return {
    top: stage.top,
    height: stage.height,
    sky: sky.length ? Math.max(...sky) : null,
    floor: floor.length ? Math.min(...floor) : null,
    band,
  };
};

/** One frame: move the sea, draw both waves, tell riding type where the surface is, and clip each copy of display type to its side. */
const draw = (svg: SVGSVGElement, tide: Tide, t: number, reduced: boolean) => {
  const doc = svg.ownerDocument;
  tide.sea = step(tide.sea, { water: tide.water, measure: measure(doc, matchMedia(BAND_QUERY).matches), reduced });
  const { front, back } = waves(tide.sea.y!, tide.sea.amp, t, innerWidth);
  svg.setAttribute("viewBox", `0 0 ${innerWidth} ${innerHeight}`);
  svg.querySelector(".tide-back")!.setAttribute("d", seaPath(back, innerWidth, innerHeight));
  svg.querySelector(".tide-front")!.setAttribute("d", seaPath(front, innerWidth, innerHeight));
  doc.documentElement.style.setProperty("--tide-y", `${front[Math.round((innerWidth * 0.12) / STEP)]}px`);
  for (const copy of doc.querySelectorAll<HTMLElement>(".tide-dry, .tide-wet")) {
    copy.style.clipPath = clipPolygon(front, copy.getBoundingClientRect(), copy.classList.contains("tide-dry") ? "dry" : "wet", innerHeight);
  }
};

/** The sea itself: a back wave and a front wave, drawn every frame behind everything. */
export const Sea = () => {
  const tide = useContext(TideContext);
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const frame = (now: number) => {
      draw(ref.current!, tide, now / 1000, reduced.matches);
      id = requestAnimationFrame(frame);
    };
    let id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [tide]);
  return (
    <svg ref={ref} className="tide-sea" aria-hidden="true">
      <path className="tide-back" />
      <path className="tide-front" />
    </svg>
  );
};

const tidesOf = (water: Water) => ("still" in water ? [water.still, water.still] : [water.low, water.high]);

/**
 * A screen in Tide's three zones. The sky holds what you read and type, the seabed what you act on.
 * The surface holds display type only, such as Today's number: it is printed dry and wet, each copy clipped to its side
 * of the wave every frame. Only the dry copy is read out; neither takes the pointer, and the wet one never takes focus.
 *
 * In a band (a short window or a phone) the seabed is a fixed band at the bottom with one primary action, `seabed`. The number
 * is printed once, in ink, at the top of the sky, and `secondary`, the actions beyond the primary one, moves into the sky.
 * Where there is room `secondary` stays in the seabed after `seabed`.
 */
export const Screen = ({ water, sky, surface, seabed, secondary }: { water: Water; sky?: ReactNode; surface?: ReactNode; seabed?: ReactNode; secondary?: ReactNode }) => {
  useWater(water);
  const band = useBand();
  const [low, high] = tidesOf(water);
  return (
    <div className="tide-screen" style={{ "--tide-low": low, "--tide-high": high } as CSSProperties}>
      <div className="tide-sky">
        <div data-tide="sky">
          {band && surface && <div className="tide-number">{surface}</div>}
          {sky}
          {band && secondary && <div className="tide-more">{secondary}</div>}
        </div>
      </div>
      <div className="tide-seabed">
        <div data-tide="seabed">
          {seabed}
          {!band && secondary}
        </div>
      </div>
      {!band && surface && (
        <>
          <div className="tide-surface tide-dry">
            {surface}
          </div>
          <div className="tide-surface tide-wet" inert aria-hidden="true">
            {surface}
          </div>
        </>
      )}
    </div>
  );
};
