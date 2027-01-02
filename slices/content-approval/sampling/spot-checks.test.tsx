import { renderToString } from "react-dom/server";
import { setLanguage } from "@ibbun/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSpotChecks, queueReReview, resumeKind, sendVerdict, submitVerdict, SpotChecksScreen, type KindReport, type SampleItem } from "./spot-checks.tsx";
import { routes } from "../web.tsx";

const kind = (over: Partial<KindReport> = {}): KindReport => ({ kind: "example", paused: false, calibrationLeft: 0, sampled: 10, errorRate: 0.1, ...over });
const sample = (over: Partial<SampleItem> = {}): SampleItem => ({
  id: "11111111-1111-4111-8111-111111111111",
  kind: "example",
  reason: "random",
  status: "pending",
  note: null,
  record: { table: "example", id: "22222222-2222-4222-8222-222222222222" },
  model: "opus",
  rubricVersion: "v1",
  at: "2026-11-07T10:00:00Z",
  versions: [{ id: "22222222-2222-4222-8222-222222222222", version: 3 }],
  text: "水を飲む。",
  translation: "I drink water.",
  ...over,
});

const render = (props: Partial<Parameters<typeof SpotChecksScreen>[0]> = {}) =>
  renderToString(<SpotChecksScreen kinds={[kind()]} samples={[sample()]} onVerdict={() => {}} onResume={() => {}} onReReview={() => {}} {...props} />).replaceAll("<!-- -->", "");

beforeEach(() => vi.stubGlobal("document", { documentElement: {} }));

afterEach(() => {
  setLanguage("en");
  vi.unstubAllGlobals();
});

describe("spot-checks screen", () => {
  it("writes why and when a sample was drawn in the language of the app", () => {
    const { at } = sample();
    expect(render()).toContain(new Date(at).toLocaleString());
    setLanguage("ja");
    const html = render();
    expect(html).toContain(new Date(at).toLocaleString("ja"));
    expect(html).toContain("審査エージェントの承認から無作為に抜き取ったものです。");
  });

  it("shows each kind's error rate and each sample's text, reviewer and why it was drawn", () => {
    const html = render();
    expect(html).toContain("Examples");
    expect(html).toContain("Error rate 10% of the last 10 sampled (up to 50)");
    expect(html).toContain("Auto-approving");
    expect(html).toContain("水を飲む。");
    expect(html).toContain("<p>I drink water.</p>");
    expect(html).not.toContain('role="alert"');
    expect(html).toContain("opus, rubric v1");
    expect(html).toContain("Random sample of the reviewer&#x27;s approvals");
    expect(html).toContain("Looks right");
    expect(html).toContain("Reject");
  });

  it("offers Resume only on a paused kind, and says approvals wait", () => {
    expect(render()).not.toContain("Resume");
    const html = render({ kinds: [kind({ paused: true, errorRate: 0.2 })], samples: [sample({ reason: "held" })] });
    expect(html).toContain("Auto-approval paused");
    expect(html).toContain("Held: this kind is paused");
    expect(html).toContain("Resume Examples");
    expect(html).toContain("not live until you approve it");
    expect(html).toContain(">Approve<");
  });

  it("marks only a paused kind as paused", () => {
    expect(render({ kinds: [kind({ paused: true })] })).toContain('<p data-paused="true">Auto-approval paused</p>');
    expect(render()).toContain("<p>Auto-approving</p>");
  });

  it("leaves Auto-approval out when there is no kind to show", () => {
    expect(render()).toContain("Auto-approval</h2>");
    expect(render({ kinds: [] })).not.toContain("Auto-approval</h2>");
  });

  it("says when a kind is calibrating", () => {
    expect(render({ kinds: [kind({ calibrationLeft: 12 })] })).toContain("the next 12 approvals are all sampled");
    expect(render({ kinds: [kind({ calibrationLeft: 1 })] })).toContain("the next 1 approvals are all sampled");
    expect(render()).not.toContain("Calibrating");
  });

  it("names the Practice Text kind and has no Batch Text card", () => {
    const html = render({ kinds: [kind({ kind: "grammar-fields" }), kind({ kind: "practice-text" })] });
    expect(html).not.toContain("Batch Texts");
    expect(html).toContain("Practice Texts");
  });

  it("says when nothing waits, or why the spot-checks could not load", () => {
    expect(render({ samples: [] })).toContain("No samples are waiting.");
    const html = render({ samples: [], error: "Supervisors only." });
    expect(html).toContain('<p role="alert">Supervisors only.</p>');
    expect(html).not.toContain("No samples are waiting.");
  });

  it("offers a re-review by Generation Run, rubric version or model, and reports how many it queued", () => {
    const html = render({ queued: 3 });
    for (const label of ["Generation Run", "Rubric version", "Model"]) expect(html).toContain(label);
    expect(html).toContain("3 queued.");
    expect(render()).not.toContain("queued.");
  });

  it("is a second route of the slice", () => {
    expect(routes.map((r) => r.path)).toEqual(["/admin/content-approval", "/admin/content-approval/spot-checks"]);
  });
});

const reply = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("spot-check requests", () => {
  it("loads kinds and samples, and explains a refusal", async () => {
    expect(await loadSpotChecks(reply(200, { kinds: [kind()], samples: [sample()] }))).toMatchObject({ samples: [{ id: "11111111-1111-4111-8111-111111111111" }] });
    expect((await loadSpotChecks(reply(403))).error).toBe("Supervisors only.");
    expect((await loadSpotChecks(reply(500))).error).toBe("Could not load the spot-checks.");
  });

  it("shows why a verdict was refused, on the reloaded list", async () => {
    const list = { kinds: [kind()], samples: [sample()] };
    const answering = (status: number, body: unknown) =>
      vi.fn(async (url: string) => (url.endsWith("/verdict") ? new Response(JSON.stringify(body), { status }) : new Response(JSON.stringify(list)))) as unknown as typeof fetch;
    const submit = (status: number, body: unknown) => submitVerdict(sample(), "reject", "", answering(status, body));
    expect(await submit(409, { message: "example x changed since it was loaded" })).toMatchObject({ error: "example x changed since it was loaded", samples: [{ id: sample().id }] });
    expect((await submit(500, "oops")).error).toBe("Could not save the verdict.");
    expect((await submit(200, {})).error).toBeUndefined();
  });

  it("posts a verdict with its note, only when there is one", async () => {
    const send = reply(200);
    await sendVerdict("11111111-1111-4111-8111-111111111111", "reject", " wrong sense ", sample().versions, send);
    await sendVerdict("11111111-1111-4111-8111-111111111111", "confirm", "  ", sample().versions, send);
    const calls = (send as unknown as ReturnType<typeof vi.fn>).mock.calls as [string, RequestInit][];
    expect(calls[0]![0]).toBe("/api/content-approval/sampling/spot-checks/11111111-1111-4111-8111-111111111111/verdict");
    expect(JSON.parse(calls[0]![1].body as string)).toEqual({ verdict: "reject", note: "wrong sense", expectedVersions: sample().versions });
    expect(JSON.parse(calls[1]![1].body as string)).toEqual({ verdict: "confirm", expectedVersions: sample().versions });
  });

  it("resumes a kind and queues a re-review", async () => {
    const resume = reply(200);
    await resumeKind("example", resume);
    expect((resume as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0]).toBe("/api/content-approval/sampling/kinds/example/resume");
    expect(await queueReReview({ model: "opus" }, reply(200, { queued: 4 }))).toBe(4);
    expect(await queueReReview({}, reply(400))).toBeNull();
  });
});
