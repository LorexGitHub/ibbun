import { describe, expect, it, vi } from "vitest";
import { createCramClient } from "./client.ts";
import { EXAMPLE_ID, ID_A, question, YAMA } from "./testing.tsx";

describe("the HTTP client", () => {
  const respond = (body: unknown, status = 200) => vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), { status }));

  it("lists items by the query it is given, leaving out what is empty", async () => {
    const fetcher = respond([YAMA]);
    const result = await createCramClient(fetcher as never).items({ level: "N5" });
    expect(result).toEqual({ ok: true, data: [YAMA] });
    await createCramClient(fetcher as never).items({ q: "山", mastery: "young" });
    expect(fetcher).toHaveBeenLastCalledWith("/api/cram/items?q=%E5%B1%B1&mastery=young", expect.anything());
    expect(fetcher).toHaveBeenCalledWith("/api/cram/items?level=N5", expect.objectContaining({ credentials: "same-origin" }));
    await createCramClient(fetcher as never).items({ level: "N5", q: "" });
    expect(fetcher).toHaveBeenLastCalledWith("/api/cram/items?level=N5", expect.anything());
  });

  it("asks for the Example after the one just seen", async () => {
    const fetcher = respond(question(ID_A));
    await createCramClient(fetcher as never).question(ID_A, EXAMPLE_ID);
    expect(fetcher.mock.calls[0]![0]).toBe(`/api/cram/items/${ID_A}/question?after=${EXAMPLE_ID}`);
    await createCramClient(fetcher as never).question(ID_A);
    expect(fetcher.mock.calls[1]![0]).toBe(`/api/cram/items/${ID_A}/question`);
  });

  it("posts a submission as JSON", async () => {
    const fetcher = respond({ status: "graded", passed: true, results: [] });
    await createCramClient(fetcher as never).submit({ studyItemId: ID_A, exampleId: EXAMPLE_ID, facets: [{ facet: "japanese", input: "やま" }], attempts: [], hintsOpened: [], revealed: false });
    const [path, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/api/cram/answers");
    expect(init).toMatchObject({ method: "POST", headers: { "content-type": "application/json" } });
    expect(JSON.parse(init.body as string)).toMatchObject({ exampleId: EXAMPLE_ID });
  });

  it("says so when the server cannot be reached", async () => {
    const offline = vi.fn(async () => Promise.reject(new TypeError("Failed to fetch")));
    expect(await createCramClient(offline as never).items({ level: "N5" })).toEqual({ ok: false, status: 0, message: "ibbun could not be reached. Try again." });
  });

  it("reports the API's message on a failure, or the status text when the body is not JSON", async () => {
    expect(await createCramClient(respond({ message: "log in first" }, 401) as never).items({ level: "N5" })).toEqual({ ok: false, status: 401, message: "log in first" });
    const notJson = vi.fn(async () => new Response("oops", { status: 502, statusText: "Bad Gateway" }));
    expect(await createCramClient(notJson as never).items({ level: "N5" })).toEqual({ ok: false, status: 502, message: "Bad Gateway" });
  });

  it.each([
    ["an item with a key it does not know", [{ ...YAMA, extra: 1 }]],
    ["an item with a Mastery it does not know", [{ ...YAMA, mastery: "expert" }]],
    ["something that is not a list", { items: [YAMA] }],
  ])("refuses a response holding %s", async (_name, body) => {
    expect(await createCramClient(respond(body) as never).items({ level: "N5" })).toMatchObject({ ok: false, status: 200, message: expect.stringContaining("does not understand") });
  });

  it("refuses a question or a verdict of the wrong shape", async () => {
    expect(await createCramClient(respond({ ...question(ID_A), exampleId: "e" }) as never).question(ID_A)).toMatchObject({ ok: false });
    expect(await createCramClient(respond({ status: "graded", results: [] }) as never).submit({ studyItemId: ID_A, exampleId: EXAMPLE_ID, facets: [], attempts: [], hintsOpened: [], revealed: false })).toMatchObject({ ok: false });
  });

  it("falls back to the status text when an error body is not { message }", async () => {
    const odd = vi.fn(async () => new Response(JSON.stringify({ message: 5 }), { status: 500, statusText: "Server Error" }));
    expect(await createCramClient(odd as never).items({ level: "N5" })).toEqual({ ok: false, status: 500, message: "Server Error" });
  });
});
