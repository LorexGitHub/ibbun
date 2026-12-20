import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConfidenceRow, loadConfidence } from "./confidence-row.tsx";
import type { ConfidenceReport } from "./wire.ts";

const none = { mean: null, p90: null, inputTokens: null, outputTokens: null };

const report = (over: Partial<ConfidenceReport> = {}): ConfidenceReport => ({
  range: "7d",
  confidence: { texts: 40, pending: 2, shares: { high: 0.75, medium: 0.2, low: 0.05 } },
  withoutText: 3,
  lowShareThreshold: 0.1,
  lowOverThreshold: false,
  cost: {
    texts: 38,
    unsplitRuns: 0,
    total: { mean: 0.0051, p90: 0.0072 },
    writer: { mean: 0.0034, p90: 0.0049, inputTokens: 3200, outputTokens: 1800 },
    reviewer: { mean: 0.0017, p90: 0.0021, inputTokens: 2500, outputTokens: 120 },
  },
  ...over,
});

const render = (props: Partial<Parameters<typeof ConfidenceRow>[0]> = {}) => renderToString(<ConfidenceRow report={report()} range="7d" onRange={() => {}} {...props} />);

describe("the Confidence row", () => {
  it("shows the number of Batch Texts, the shares and the batches left without a text", () => {
    const html = render();
    expect(html).toContain("40 Batch Texts");
    expect(html).toContain("High 75%");
    expect(html).toContain("Medium 20%");
    expect(html).toContain("Low 5%");
    expect(html).toContain("2 waiting for a Confidence");
    expect(html).toContain("3 batches left without a text");
  });

  it("shows the token cost per text, split writer and reviewer", () => {
    const html = render();
    expect(html).toContain("$0.0051");
    expect(html).toContain("$0.0072");
    expect(html).toContain("Writer");
    expect(html).toContain("$0.0034");
    expect(html).toContain("3,200");
    expect(html).toContain("1,800");
    expect(html).toContain("Reviewer");
    expect(html).toContain("$0.0017");
    expect(html).toContain("2,500");
    expect(html).toContain("120");
    expect(html).toContain("38 texts");
  });

  it("shows a Low share over the threshold in the error colour, and no other time", () => {
    expect(render()).not.toContain("--color-error");
    const html = render({ report: report({ lowOverThreshold: true, confidence: { texts: 10, pending: 0, shares: { high: 0.7, medium: 0.1, low: 0.2 } } }) });
    expect(html).toContain("var(--color-error)");
    expect(html).toContain("Low 20%");
    expect(html).toContain("above 10%");
  });

  it("says when there is nothing to show yet", () => {
    const empty = report({ confidence: { texts: 0, pending: 0, shares: null }, withoutText: 0, cost: { texts: 0, unsplitRuns: 0, total: { mean: null, p90: null }, writer: none, reviewer: none } });
    const html = render({ report: empty });
    expect(html).toContain("0 Batch Texts");
    expect(html).toContain("no Confidence yet");
    expect(html).toContain("no cost yet");
    expect(html).not.toContain("NaN");
  });

  it("mentions runs from before the token split", () => {
    expect(render({ report: report({ cost: { ...report().cost, unsplitRuns: 4 } }) })).toContain("4 runs from before input and output tokens were recorded");
  });

  it("offers the 7 and 30 day ranges and marks the chosen one", () => {
    const html = render({ range: "30d" });
    expect(html).toContain("Last 7 days");
    expect(html).toContain("Last 30 days");
    expect(html).toMatch(/<option value="30d" selected/);
  });

  it("shows why the row could not load, or that it is loading", () => {
    expect(render({ report: undefined, error: "Could not load the Confidence figures." })).toContain("Could not load the Confidence figures.");
    expect(render({ report: undefined })).not.toContain("Batch Texts:");
  });
});

describe("loadConfidence", () => {
  const answer = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });

  it("asks for the range and reads the report", async () => {
    let url = "";
    const loaded = await loadConfidence("30d", async (input) => {
      url = String(input);
      return new Response(JSON.stringify(report({ range: "30d" })));
    });
    expect(url).toBe("/api/content-approval/confidence?range=30d");
    expect(loaded).toEqual({ report: report({ range: "30d" }) });
  });

  it("says supervisors only on 403, and a plain failure otherwise", async () => {
    expect(await loadConfidence("7d", answer({}, 403))).toEqual({ error: "Supervisors only." });
    expect(await loadConfidence("7d", answer({}, 500))).toEqual({ error: "Could not load the Confidence figures." });
  });

  it("refuses an answer in a shape it does not know", async () => {
    expect(await loadConfidence("7d", answer({ range: "7d" }))).toEqual({ error: "The Confidence figures came in a shape this page does not know." });
  });
});
