import { describe, expect, it } from "vitest";
import { completeDetail } from "./review.ts";

describe("completeDetail", () => {
  it("fills what a review leaves out with nothing, not revealed", () => {
    expect(completeDetail({ hintsOpened: ["hint"] })).toMatchObject({ facets: [], attempts: [], hintsOpened: ["hint"], revealed: false });
  });

  it("keeps what a review reports", () => {
    expect(completeDetail({ revealed: true, attempts: [{ facet: "cloze", input: "x" }] })).toMatchObject({ attempts: [{ facet: "cloze", input: "x" }], revealed: true });
  });
});
