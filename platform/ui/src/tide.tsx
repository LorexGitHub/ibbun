import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { BAND_QUERY, clipPolygon, seaPath, STILL, step, STEP, swell, waves, type Measure, type Sea as SeaState, type Water } from "./sea.ts";

type Tide = { water: Water; sea: SeaState };

const newTide = (): Tide => ({ water: STILL, sea: { level: 0, y: null, amp: 0, kick: 0 } });

const TideContext = createContext<Tide>(newTide());

export const TideProvider = ({ children }: { children: ReactNode }) => {
  const [tide] = useState(newTide);
  return <TideContext.Provider value={tide}>{children}</TideContext.Provider>;
};

export const useWater = (water: Water) => {
  const tide = useContext(TideContext);
  const key = JSON.stringify(water);
  useEffect(() => {
    tide.water = "still" in water ? { still: water.still } : { low: water.low, high: water.high, at: water.at };
    return () => {
      tide.water = STILL;
    };
  }, [tide, key]);
};

export const useSwell = () => {
  const tide = useContext(TideContext);
  return useCallback(() => {
    tide.sea = swell(tide.sea);
  }, [tide]);
};

const sized = (doc: Document, selector: string) =>
  [...doc.querySelectorAll(selector)].filter((el) => !el.querySelector(".tide-screen")).map((el) => el.getBoundingClientRect()).filter((box) => box.height > 0);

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
