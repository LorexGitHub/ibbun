import { describe, expect, it } from "vitest";
import slice from "../register.ts";

describe("the account slice", () => {
  it("registers a Settings nav entry, the sign-up, login, reset and settings screens and the welcome", async () => {
    expect(slice.name).toBe("account");
    expect(slice.nav).toMatchObject({ label: "Settings", path: "/settings", place: "account" });
    const part = await slice.web!();
    expect(part.routes!.map((r) => r.path)).toEqual(["/signup", "/login", "/forgot-password", "/reset-password", "/settings"]);
    expect([slice.nav, ...part.routes!.slice(0, 4)].map((at) => at!.look)).toEqual(Array(5).fill("karuta"));
    expect(part.widgets!.map((w) => w.slot)).toEqual(["welcome"]);
  });
});
