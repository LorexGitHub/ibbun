import { clamp, lerp, settle } from "./easing.ts";

export type Frame = { cards: number; radius: number; belly: number; climb: number; fov: number; eye: readonly [height: number, distance: number]; room: number };

export const WIDE: Frame = { cards: 40, radius: 2.9, belly: 1, climb: 2.5, fov: 36, eye: [3.7, 14], room: 0.36 };
export const TALL: Frame = { cards: 26, radius: 1.6, belly: 0.35, climb: 2.75, fov: 50, eye: [4.4, 12.4], room: 0.25 };

export const frameOf = (tall: boolean) => (tall ? TALL : WIDE);
export const isTall = () => innerHeight > innerWidth;

export const LOOK_AT = 2.3;
export const BOX = { width: 2.3, height: 1.15, depth: 1.7, wall: 0.09 };
export const CARD = { width: 0.58, height: 0.81 };
export const RIM = { x: 1.165, y: BOX.height + 0.0675 };
export const LID = { width: 2.42, height: 0.3, depth: 1.86, round: 0.05, under: 0.162, tilt: -1.25, forward: 0.15 };

const [flat, steep] = [Math.cos(LID.tilt), -Math.sin(LID.tilt)];
const standing = LID.round + steep * (LID.width / 2 - LID.round) + flat * (LID.height / 2 - LID.round);
export const LID_REST = { x: RIM.x + (flat * (RIM.y - standing) + LID.under) / steep, y: standing, z: LID.forward };

export type Spot = { x: number; y: number; z: number; tip: number; turn: number; lean: number; scale: number; out: boolean };

const ROUNDS = Math.PI * 6;

export const spinToFront = (place: number, frame: Frame, spin: number) => {
  const turn = spin + (place / frame.cards) * ROUNDS;
  return spin - (turn - Math.round(turn / (Math.PI * 2)) * Math.PI * 2);
};

export const cardInRing = (place: number, frame: Frame, seconds: number, spin: number, boost: number): Spot => {
  const along = place / frame.cards;
  const risen = settle((seconds - 0.95 - along * 1.5) / 1.5);
  const turn = spin + along * ROUNDS + (1 - risen) * 4;
  const radius = (frame.radius + Math.sin(along * Math.PI) * frame.belly) * risen;
  return {
    x: Math.sin(turn) * radius,
    y: lerp(0.35 + along * 0.4, 2.25 + along * frame.climb + Math.sin(seconds * 0.8 + place) * 0.05, risen),
    z: Math.cos(turn) * radius,
    tip: lerp(-Math.PI / 2, -0.08, clamp(risen * 1.6)),
    turn: turn + boost * Math.PI * 2,
    lean: risen * 0.1,
    scale: lerp(0.9, 1.2, risen) * (1 + boost * 0.3),
    out: risen !== 0,
  };
};
