// why: @vitest-environment happy-dom
import { describe, expect, test } from "vitest";
import { path } from "./flight.ts";

const box = (x: number, y: number, width: number, height: number) => new DOMRect(x, y, width, height);

describe("the flight of a taken card", () => {
  const frames = path(box(100, 400, 60, 80), box(500, 100, 20, 40));

  test("starts at rest on the mat", () => expect(frames[0]).toEqual({ transform: "none", opacity: 1 }));

  test("is lifted first", () => expect(frames[1]).toMatchObject({ transform: "translate(38px, -58px) scale(1.1)" }));

  test("ends on the middle of the gap, at the gap's height", () => expect(frames[2]).toMatchObject({ transform: "translate(380px, -320px) scale(0.5)" }));
});
