import { describe, expect, it } from "vitest";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { connectGrammarSeed } from "./connect.ts";

const authoring = createFakeAuthoring(emptyGraph());
const content = { authoring, transact: <T>(work: (auth: typeof authoring) => Promise<T>) => work(authoring) };
const env = { SUDACHI_URL: "http://sudachi.test" };

describe("connectGrammarSeed", () => {
  it("wires Sudachi, the queue and the content without connecting to any of them", () => {
    expect(Object.keys(connectGrammarSeed(content, env)).sort()).toEqual(["authoring", "jobs", "nlp", "transact"]);
  });

  it("fails naming SUDACHI_URL when it is missing", () => {
    expect(() => connectGrammarSeed(content, {})).toThrow("SUDACHI_URL is not set");
  });

  it("treats an empty setting as missing", () => {
    expect(() => connectGrammarSeed(content, { ...env, SUDACHI_URL: "" })).toThrow("SUDACHI_URL is not set");
  });
});
