export const INNER = "#a32a1c";

export const PATTERNS = [
  ["ながら"], ["まで"], ["より"], ["たい"], ["ています"], ["てください"], ["てもいい", "ですか"], ["ことが", "できます"],
  ["ので"], ["たことが", "あります"], ["つもり", "です"], ["前に"], ["ほしい"], ["しか"], ["ましょう"], ["がいます"],
  ["後で"], ["ませんか"], ["は"], ["を"], ["から"], ["が"], ["や"], ["でしょう"],
  ["だけ"], ["てから"], ["なければ", "なりません"], ["ては", "いけません"], ["たり", "たり"], ["すぎます"], ["なります"], ["とき"],
] as const;

export const patternAt = (place: number) => PATTERNS[(place * 7) % PATTERNS.length]!;

export const ART = { width: 1024, height: 512 };

type Stroke = { d: string; line?: number; fill?: "gold" | "edge" };

const wave = (x: number, y: number): Stroke => ({ d: `M${x} ${y}q131 40 262 0t262 0 262 0 262 0 262 0 262 0`, line: 3 });

const pine = (x: number, y: number, size: number): Stroke[] => {
  const [across, up] = [size * 1.12, size * 0.6];
  const ribs = Array.from({ length: 17 }, (_, rib) => {
    const angle = ((rib + 1) * Math.PI) / 18;
    const at = (reach: number) => `${(x - Math.cos(angle) * across * reach).toFixed(1)} ${(y - Math.sin(angle) * up * reach).toFixed(1)}`;
    return `M${at(0.18)}L${at(0.92)}`;
  });
  return [
    { d: `M${x - across} ${y}a${across} ${up} 0 0 1 ${across * 2} 0z`, line: 4, fill: "edge" },
    { d: ribs.join(""), line: 2.5 },
  ];
};

export const STROKES: readonly Stroke[] = [
  wave(-262, 358), wave(-304, 387), wave(-345, 415), wave(-387, 443), wave(-429, 471),
  { d: "M706 174a72 72 0 1 0 144 0a72 72 0 1 0-144 0z", fill: "gold" },
  { d: "M133 420C246 338 123 256 266 133", line: 15 },
  { d: "M189 287Q307 317 420 256", line: 8 },
  ...pine(266, 133, 96), ...pine(430, 246, 82), ...pine(92, 236, 74),
];
