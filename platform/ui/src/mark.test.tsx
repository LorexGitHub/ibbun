// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Mark } from "./index.ts";

afterEach(cleanup);

const shapes = (svg: Element) =>
  [...svg.querySelectorAll("*")].map((shape) => [shape.tagName.toLowerCase(), ...[...shape.attributes].map(({ name, value }) => `${name}=${value}`).sort()]);

describe("Mark", () => {
  it.each(["assets/icon.svg", "apps/web/src/icon.svg"])("is the same drawing as %s", (file) => {
    const page = document.createElement("div");
    page.innerHTML = readFileSync(join(import.meta.dirname, "../../..", file), "utf8");
    const { container } = render(<Mark />);
    expect(shapes(container.firstElementChild!)).toEqual(shapes(page.firstElementChild!));
  });

  it("shows 文 on a grab card, hidden from screen readers, at the size it is given", () => {
    const { container } = render(<Mark size={48} />);
    const svg = container.firstElementChild!;
    expect(svg.getAttribute("width")).toBe("48");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.querySelector("g[transform] > rect + path")).not.toBeNull();
  });
});
