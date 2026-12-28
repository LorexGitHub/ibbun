export const lerp = (from: number, to: number, at: number) => from + (to - from) * at;

export const clamp = (x: number) => Math.min(1, Math.max(0, x));

export const smooth = (x: number) => {
  const at = clamp(x);
  return at * at * (3 - 2 * at);
};

export const settle = (x: number) => 1 - (1 - clamp(x)) ** 4;

export const swing = (x: number) => {
  const at = clamp(x);
  const near = Math.min(at, 1 - at);
  const bend = 8 * near ** 4;
  return at === near ? bend : 1 - bend;
};

export const damp = (value: number, to: number, seconds: number, rate: number) => to + (value - to) * Math.exp(-rate * seconds);
