import { createFakeContentGraph, emptyGraph } from "@ibbun/content-graph/testing";
import { describe, expect, it } from "vitest";
import { CreditsResponse } from "../contract.ts";
import { creditsApi } from "./credits-api.ts";

const graph = emptyGraph();
graph.importRun.push({ id: "run-1", dataset: "jmdict", upstreamVersion: "2026-11-02", checksum: "x", status: "applied", counts: {}, appliedAt: new Date("2026-11-02T00:00:00Z") });
graph.provenance.push({ id: "prov-1", source: { kind: "derived", process: "tts", version: "1" }, licence: "voicevox", author: "四国めたん", sourceUrl: null, inputs: [] });

const app = () => creditsApi(() => createFakeContentGraph(graph));

const credits = async () => {
  const res = await app().request("/");
  expect(res.status).toBe(200);
  const body = CreditsResponse.safeParse(await res.json());
  expect(body.success).toBe(true);
  return body.success ? body.data.credits : [];
};

describe("GET /api/credits", () => {
  it.each(["/?x=1", "/?page=2", "/?a=1&a=2"])("rejects the query %s with 400 and a message", async (path) => {
    const res = await app().request(path);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ message: expect.any(String) });
  });

  it("rejects a request that carries a body with 413", async () => {
    const res = await app().request("/", { headers: { "content-length": "5" } });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ message: expect.any(String) });
  });

  it("lists every source, including Waller and stephenmk, and no KanjiVG, UniDic, ja Wiktionary or VOICEVOX credit", async () => {
    const names = (await credits()).map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(["JMdict", "KANJIDIC2", "hanabira", "Jonathan Waller's JLPT Resources (Tanos)", "yomitan-jlpt-vocab (stephenmk)"]));
    expect(names.filter((n) => /kanjivg|unidic|wiktionary|voicevox/i.test(n))).toEqual([]);
  });

  it("gives the live version and date of an imported source as ISO text, and nulls for one never imported", async () => {
    const list = await credits();
    expect(list.find((c) => c.name === "JMdict")).toMatchObject({ version: "2026-11-02", appliedAt: "2026-11-02T00:00:00.000Z" });
    expect(list.find((c) => c.name === "Tatoeba")).toMatchObject({ version: null, appliedAt: null });
  });
});
