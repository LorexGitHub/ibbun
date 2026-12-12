import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, learningPathConfigFromEnv } from "./config.ts";

describe("learningPathConfigFromEnv", () => {
  it("defaults to grammar-v2", () => {
    expect(learningPathConfigFromEnv({})).toEqual(DEFAULT_CONFIG);
    expect(DEFAULT_CONFIG).toEqual({ strategy: "grammar-v2" });
  });

  it("reads the strategy", () => {
    expect(learningPathConfigFromEnv({ LEARNING_PATH_STRATEGY: "grammar-v2" })).toEqual({ strategy: "grammar-v2" });
  });

  it("names an invalid strategy, including the retired frequency-v1", () => {
    expect(() => learningPathConfigFromEnv({ LEARNING_PATH_STRATEGY: "frequency-v1" })).toThrow(/LEARNING_PATH_STRATEGY: /);
  });

  it("rejects an empty, padded or differently cased strategy", () => {
    for (const value of ["", " ", " grammar-v2", "grammar-v2 ", "GRAMMAR-V2"]) {
      expect(() => learningPathConfigFromEnv({ LEARNING_PATH_STRATEGY: value })).toThrow(/LEARNING_PATH_STRATEGY: /);
    }
  });
});
