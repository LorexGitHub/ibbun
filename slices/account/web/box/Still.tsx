import type { CSSProperties } from "react";
import { GrabCard } from "@ibbun/ui";
import { ART, INNER, STROKES } from "./art.ts";
import { cardAt } from "./cards.ts";
import { BOX, cardInRing, LID, LID_REST, LOOK_AT, TALL, WIDE, type Frame } from "./ring.ts";

const RESTED_S = 6;
const SPIN = 0.9;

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

const Lid = () => {
  const lean = `rotateZ(${-LID.tilt}rad)`;
  const { x, y, z } = LID_REST;
  const under = LID.height / 2;
  return (
    <>
      <Wall width={LID.width} height={LID.depth} paint={INNER} style={at(x + Math.sin(LID.tilt) * under, y - Math.cos(LID.tilt) * under, z, `${lean} rotateX(90deg)`)} />
      <Wall width={LID.width} height={LID.height} paint={EDGE} style={at(x, y, z + LID.depth / 2, lean)} />
    </>
  );
};

const Card = ({ place, frame }: { place: number; frame: Frame }) => {
  const { x, y, z, tip, turn, lean, scale } = cardInRing(place, frame, RESTED_S, SPIN, 0);
  return (
    <span className="still-card" data-place={place} style={at(x, y, z, `rotateX(${-tip}rad) rotateY(${turn}rad) rotateZ(${-lean}rad) scale(${scale})`)}>
      <GrabCard pattern={cardAt(place).pattern.join("")} />
      <span className="grab-back" />
    </span>
  );
};

const Scene = ({ frame, name }: { frame: Frame; name: string }) => (
  <span className={`still-scene ${name}`}>
    <Tray />
    <Lid />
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
