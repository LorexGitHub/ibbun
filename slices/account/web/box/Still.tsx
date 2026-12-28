import type { CSSProperties } from "react";
import { GrabCard } from "@ibbun/ui";
import { ART, INNER, patternAt, STROKES } from "./art.ts";
import { BOX, cardInRing, LID, LOOK_AT, TALL, WIDE, type Frame } from "./ring.ts";

const RESTED_S = 6;
const SPIN = 0.9;
// why: the floor hides the lower end of the leaning lid, so the still draws only the part above it.
const LID_SEEN = 1.9;

const em = (length: number) => `${length.toFixed(3)}em`;

const at = (x: number, y: number, z: number, turned = "") => ({ transform: `translate(-50%, -50%) translate3d(${em(x)}, ${em(LOOK_AT - y)}, ${em(z)}) ${turned}` });

const Wall = ({ width, height, paint, art = false, ...place }: { width: number; height: number; paint: string; art?: boolean; style: CSSProperties }) => (
  <span className="still-part" style={{ ...place.style, width: em(width), height: em(height), background: paint }}>
    {art && (
      <svg viewBox={`0 0 ${ART.width} ${ART.height}`} preserveAspectRatio="none">
        {STROKES.map(({ d, line, fill }) => (
          <path key={d} d={d} strokeWidth={line} fill={fill ? `var(--karuta-${fill})` : "none"} />
        ))}
      </svg>
    )}
  </span>
);

const inShade = (share: number) => `color-mix(in oklab, ${INNER}, var(--karuta-on-card) ${share}%)`;
const EDGE = "var(--karuta-edge)";
const { width, height, depth } = BOX;
const MIDDLE = height / 2 + 0.05;

const Tray = () => (
  <>
    <Wall width={width} height={depth} paint={inShade(55)} style={at(0, 0.1, 0, "rotateX(90deg)")} />
    <Wall width={width} height={height} paint={INNER} style={at(0, MIDDLE, -depth / 2)} />
    <Wall width={depth} height={height} paint={inShade(30)} style={at(-width / 2, MIDDLE, 0, "rotateY(90deg)")} />
    <Wall width={depth} height={height} paint={inShade(30)} style={at(width / 2, MIDDLE, 0, "rotateY(90deg)")} />
    <Wall width={width} height={height} paint={EDGE} art style={{ ...at(0, MIDDLE, depth / 2), borderTop: "0.035em solid var(--karuta-gold)" }} />
  </>
);

const Lid = ({ frame }: { frame: Frame }) => {
  const lean = `rotateZ(${-LID.tilt}rad)`;
  return (
    <>
      <Wall width={LID_SEEN} height={1.86} paint={INNER} style={at(frame.lid - 0.113, 0.854, 0, `${lean} rotateX(90deg)`)} />
      <Wall width={LID_SEEN} height={0.3} paint={EDGE} style={at(frame.lid - 0.113, 0.854, 0.93, lean)} />
    </>
  );
};

const Card = ({ place, frame }: { place: number; frame: Frame }) => {
  const { x, y, z, tip, turn, lean, scale } = cardInRing(place, frame, RESTED_S, SPIN, 0);
  return (
    <span className="still-card" style={at(x, y, z, `rotateX(${-tip}rad) rotateY(${turn}rad) rotateZ(${-lean}rad) scale(${scale})`)}>
      <GrabCard pattern={patternAt(place).join("")} />
      <span className="grab-back" />
    </span>
  );
};

const Scene = ({ frame, name }: { frame: Frame; name: string }) => (
  <span className={`still-scene ${name}`}>
    <Tray />
    <Lid frame={frame} />
    {Array.from({ length: frame.cards }, (_, place) => (
      <Card key={place} place={place} frame={frame} />
    ))}
  </span>
);

export const Still = () => (
  <div className="still">
    <Scene frame={WIDE} name="still-wide" />
    <Scene frame={TALL} name="still-tall" />
  </div>
);
