import { describe, expect, it } from "vitest";
import type { AuthEvent } from "./events.ts";
import { answerFailedLogin, guardRequest, ipOf, oldEmailOfChange } from "./policy.ts";

const jwt = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;

describe("oldEmailOfChange", () => {
  const change = jwt({ email: "old@x.test", updateTo: "new@x.test" });

  it("names the old address when the change-email link moves an address", () => {
    expect(oldEmailOfChange({ path: "/verify-email", query: { token: change } }, "new@x.test")).toBe("old@x.test");
  });

  it.each([
    ["any other endpoint", { path: "/update-user", query: { token: change } }, "new@x.test"],
    ["a request with no context", null, "new@x.test"],
    ["a link without a token", { path: "/verify-email", query: {} }, "new@x.test"],
    ["a link without a query", { path: "/verify-email" }, "new@x.test"],
    ["a sign-up verification, which keeps the address", { path: "/verify-email", query: { token: jwt({ email: "a@x.test" }) } }, "a@x.test"],
    ["a token with no email claim", { path: "/verify-email", query: { token: jwt({}) } }, "a@x.test"],
    ["a token whose email claim is not a string", { path: "/verify-email", query: { token: jwt({ email: 5 }) } }, "a@x.test"],
    ["a token whose email claim is not an address", { path: "/verify-email", query: { token: jwt({ email: "nope" }) } }, "a@x.test"],
    ["a token whose payload is not JSON", { path: "/verify-email", query: { token: "h.bm90IGpzb24.s" } }, "a@x.test"],
    ["a token whose payload is a JSON array", { path: "/verify-email", query: { token: `h.${Buffer.from("[]").toString("base64url")}.s` } }, "a@x.test"],
    ["a token with no payload part", { path: "/verify-email", query: { token: "abc" } }, "a@x.test"],
  ])("names nothing for %s", (_, ctx, newEmail) => {
    expect(oldEmailOfChange(ctx, newEmail)).toBeUndefined();
  });
});

describe("answerFailedLogin", () => {
  const login = { url: "http://m.test/api/auth/sign-in/email", headers: new Headers({ "x-forwarded-for": "10.1.2.3" }) };

  it("turns any failed login into one 401 answer and logs it with the IP", async () => {
    const events: AuthEvent[] = [];
    const answer = answerFailedLogin(login, Response.json({ code: "EMAIL_NOT_VERIFIED" }, { status: 403 }), (e) => void events.push(e));
    expect(answer.status).toBe(401);
    expect(await answer.json()).toEqual({ code: "LOGIN_FAILED", message: "email or password is wrong" });
    expect(events).toEqual([{ type: "login-failed", ip: "10.1.2.3" }]);
  });

  it.each([
    ["a successful login", login, 200],
    ["a rate-limited login", login, 429],
    ["a failure on another endpoint", { ...login, url: "http://m.test/api/auth/sign-up/email" }, 400],
  ])("passes %s through unchanged", (_, request, status) => {
    const response = new Response(null, { status });
    expect(answerFailedLogin(request, response, () => expect.unreachable())).toBe(response);
  });
});

describe("ipOf", () => {
  const over = (headers: Headers) => ({ request: { headers } });

  it("takes the client, the first address the proxy reports", () => {
    expect(ipOf(over(new Headers({ "x-forwarded-for": " 203.0.113.9 , 10.0.0.1" })))).toBe("203.0.113.9");
  });

  it.each([[null], [undefined], [{}]])("answers null for the call %j", (call) => {
    expect(ipOf(call)).toBeNull();
  });

  it("answers null without the header", () => {
    expect(ipOf(over(new Headers()))).toBeNull();
    expect(ipOf(over(new Headers({ "x-forwarded-for": "" })))).toBeNull();
  });

  it.each([["not-an-ip"], ["999.1.1.1"], ["10.0.0.1:80"], ["<script>"]])("answers null for the address %s", (address) => {
    expect(ipOf(over(new Headers({ "x-forwarded-for": address })))).toBeNull();
  });

  it("reads an IPv6 address", () => {
    expect(ipOf(over(new Headers({ "x-forwarded-for": "2001:db8::1" })))).toBe("2001:db8::1");
  });

  it("answers null for a call that did not come in over HTTP", () => {
    expect(ipOf(undefined)).toBeNull();
    expect(ipOf(null)).toBeNull();
    expect(ipOf({})).toBeNull();
  });
});

describe("guardRequest", () => {
  const deps = { db: undefined as never, now: () => new Date() };

  it.each([
    ["no body", { path: "/delete-user" }],
    ["no password", { path: "/delete-user", body: {} }],
  ])("asks for the password to delete an account when the request has %s", async (_, ctx) => {
    await expect(guardRequest(ctx, deps)).rejects.toMatchObject({ statusCode: 400 });
  });

  it.each([["an empty password", ""], ["a number", 5], ["a password over 128 characters", "p".repeat(129)]])(
    "refuses to delete an account with %s as the password",
    async (_, password) => {
      await expect(guardRequest({ path: "/delete-user", body: { password } }, deps)).rejects.toMatchObject({ statusCode: 400 });
    },
  );

  it.each([
    ["no body", undefined],
    ["an unknown field", { email: "a@ibbun.test", password: "p", name: "n", role: "supervisor" }],
    ["no name", { email: "a@ibbun.test", password: "p" }],
    ["a bad email", { email: "nope", password: "p", name: "n" }],
  ])("refuses a sign-up with %s", async (_, body) => {
    await expect(guardRequest({ path: "/sign-up/email", body }, deps)).rejects.toMatchObject({ statusCode: 400 });
  });
});
