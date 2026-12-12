import { describe, expect, it, vi } from "vitest";
import { createLevelsClient } from "../web/client.ts";

const reply = (status: number, body: unknown, statusText = "") => vi.fn(async () => new Response(JSON.stringify(body), { status, statusText }));

describe("the Active Levels client", () => {
  it("reads the levels with the session cookie", async () => {
    const fetcher = reply(200, { levels: ["N5"] });
    expect(await createLevelsClient(fetcher as never).get()).toEqual({ ok: true, data: { levels: ["N5"] } });
    expect(fetcher).toHaveBeenCalledWith("/api/account/active-levels", { credentials: "same-origin" });
  });

  it("saves the levels as JSON", async () => {
    const fetcher = reply(200, { levels: ["N4", "N3"] });
    expect(await createLevelsClient(fetcher as never).save(["N4", "N3"])).toEqual({ ok: true, data: { levels: ["N4", "N3"] } });
    expect(fetcher).toHaveBeenCalledWith("/api/account/active-levels", {
      credentials: "same-origin",
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ levels: ["N4", "N3"] }),
    });
  });

  it("gives the server's message, or the status text when it sent none", async () => {
    expect(await createLevelsClient(reply(400, { message: "not a valid list of levels" }) as never).get()).toEqual({ ok: false, status: 400, message: "not a valid list of levels" });
    const bare = vi.fn(async () => new Response("<html>", { status: 502, statusText: "Bad Gateway" }));
    expect(await createLevelsClient(bare as never).get()).toEqual({ ok: false, status: 502, message: "Bad Gateway" });
  });

  it("refuses a success reply that is not a list of levels", async () => {
    expect(await createLevelsClient(reply(200, { levels: ["N9"] }) as never).get()).toEqual({ ok: false, status: 502, message: "the server sent levels in an unexpected shape" });
    expect(await createLevelsClient(reply(200, { levels: ["N5"], extra: 1 }) as never).get()).toMatchObject({ ok: false, status: 502 });
  });

  it("does not trust an error body with extra keys or an empty message", async () => {
    expect(await createLevelsClient(reply(400, { message: "", other: 1 }, "Bad Request") as never).get()).toEqual({ ok: false, status: 400, message: "Bad Request" });
  });
});
