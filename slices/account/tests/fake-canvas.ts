import { vi } from "vitest";

const short = (value: unknown) => (typeof value === "number" ? Math.round(value * 100) / 100 : value);

const penFor = (log: string[]) =>
  new Proxy(
    { getImageData: (...area: number[]) => (log.push(`getImageData(${area.join(" ")})`), { data: [10, 20, 30, 255] }) } as Record<string, unknown>,
    {
      get: (own, name: string) => own[name] ?? ((...args: unknown[]) => void log.push(`${name}(${args.map((arg) => (arg instanceof FakePath ? arg.d.slice(0, 24) : short(arg))).join(" ")})`)),
      set: (_, name: string, value) => log.push(`${name}=${short(value)}`) > 0,
    },
  );

class FakePath {
  constructor(readonly d: string) {}
}

export const drawings: string[][] = [];

export const fakeCanvas = (webgl: () => unknown = () => null) => {
  drawings.length = 0;
  vi.stubGlobal("Path2D", FakePath);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((kind: string) => {
    if (kind !== "2d") return webgl();
    const log: string[] = [];
    drawings.push(log);
    return penFor(log);
  }) as never);
};
