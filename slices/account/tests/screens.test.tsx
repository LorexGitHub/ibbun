// @vitest-environment happy-dom the screens render into a DOM
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TrialContext } from "@ibbun/ui";
import type { ActiveSession, LearnerClient, Preferences, Result } from "@ibbun/learner/client";
import { ClientContext, LevelsContext, type LevelsClient } from "../web/client.ts";
import { routes, widgets } from "../web/index.ts";
import { deviceName } from "../web/account.tsx";
import type { ActiveLevels } from "../contract.ts";

afterEach(cleanup);

const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
const fail = (status: number, message: string): Result<never> => ({ ok: false, status, message });
const PREFS: Preferences = {
  furigana: "mixed",
  convertRomaji: true,
  explanations: "english",
  batchSize: 5,
  batchTextEvery: 3,
  newPerDay: null,
  reviewsPerDay: null,
};
const SESSIONS: ActiveSession[] = [
  { id: "mine", ipAddress: null, userAgent: "Firefox", createdAt: "c", lastUsedAt: "2026-11-05T10:00:00Z", current: true },
  { id: "other", ipAddress: null, userAgent: "Chrome", createdAt: "c", lastUsedAt: "2026-11-04T10:00:00Z", current: false },
];

const fakeClient = (overrides: Partial<Record<keyof LearnerClient, unknown>> = {}) =>
  ({
    signUp: vi.fn(async () => ok(null)),
    resendVerification: vi.fn(async () => ok(null)),
    signIn: vi.fn(async () => ok(null)),
    signOut: vi.fn(async () => ok(null)),
    signOutEverywhere: vi.fn(async () => ok(null)),
    requestPasswordReset: vi.fn(async () => ok(null)),
    resetPassword: vi.fn(async () => ok(null)),
    changePassword: vi.fn(async () => ok(null)),
    changeEmail: vi.fn(async () => ok(null)),
    deleteAccount: vi.fn(async () => ok(null)),
    endSession: vi.fn(async () => ok(null)),
    session: vi.fn(async () => ok({ learnerId: "l1", email: "a@x.test", role: "learner" })),
    listSessions: vi.fn(async () => ok(SESSIONS)),
    preferences: vi.fn(async () => ok(PREFS)),
    changePreferences: vi.fn(async (change: object) => ok({ ...PREFS, ...change })),
    ...overrides,
  }) as unknown as LearnerClient & Record<string, ReturnType<typeof vi.fn>>;

const Where = () => <p data-testid="where">{useLocation().pathname + useLocation().search}</p>;

const fakeLevels = (saved: ActiveLevels["levels"] = ["N5"]) => {
  let levels = saved;
  return {
    get: vi.fn(async () => ok({ levels })),
    save: vi.fn(async (next: ActiveLevels["levels"]) => ok({ levels: (levels = next) })),
  } satisfies LevelsClient;
};

const open = (path: string, client = fakeClient(), levels: LevelsClient = fakeLevels()) => {
  const { container } = render(
    <ClientContext.Provider value={client}>
      <LevelsContext.Provider value={levels}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            {routes.map((r) => (
              <Route key={r.path} path={r.path} element={<r.component />} />
            ))}
            <Route path="*" element={<p>elsewhere</p>} />
          </Routes>
          <Where />
        </MemoryRouter>
      </LevelsContext.Provider>
    </ClientContext.Provider>,
  );
  return Object.assign(client, { container });
};
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const where = () => screen.getByTestId("where").textContent;

describe("sign up", () => {
  it("says 'check your email' and offers a resend", async () => {
    const client = open("/signup");
    expect(screen.queryByRole("button", { name: "Send the link again" })).toBeNull();
    type("Email", "new@x.test");
    type("Password", "a long and unusual passphrase");
    press("Sign up");
    expect((await screen.findByRole("status")).textContent).toContain("Check your email");
    expect(client.signUp).toHaveBeenCalledWith("new@x.test", "a long and unusual passphrase");
    press("Send the link again");
    await waitFor(() => expect(client.resendVerification).toHaveBeenCalledWith("new@x.test"));
  });

  it("shows the server's message when sign-up is refused, with no resend", async () => {
    open("/signup", fakeClient({ signUp: vi.fn(async () => fail(400, "This password appears in a known data breach.")) }));
    type("Email", "a@x.test");
    type("Password", "password1234567");
    press("Sign up");
    expect((await screen.findByRole("alert")).textContent).toContain("data breach");
    expect(screen.queryByRole("button", { name: "Send the link again" })).toBeNull();
  });
});

describe("guest login", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("offers Try Showcase only in showcase mode", () => {
    open("/signup");
    expect(screen.queryByRole("button", { name: "Try Showcase" })).toBeNull();
    cleanup();
    vi.stubEnv("VITE_SHOWCASE", "1");
    open("/signup");
    expect(screen.getByRole("button", { name: "Try Showcase" })).toBeTruthy();
  });

  it("in showcase mode, the sign-up form stays but is locked, with Try Showcase above", () => {
    vi.stubEnv("VITE_SHOWCASE", "1");
    open("/signup");
    const heading = screen.getByRole("heading", { level: 1, name: "Sign up" });
    const tryIt = screen.getByRole("button", { name: "Try Showcase" });
    expect(tryIt.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const label of ["Email", "Password"]) {
      const input = screen.getByLabelText(label) as HTMLInputElement;
      expect(input.disabled).toBe(true);
      expect(input.placeholder).toBe("Unavailable in the showcase");
    }
    expect((screen.getByRole("button", { name: "Sign up" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("in showcase mode, someone with an account logs in next to Try Showcase, with no reset by mail", async () => {
    vi.stubEnv("VITE_SHOWCASE", "1");
    const client = open("/login");
    expect(screen.getByRole("button", { name: "Try Showcase" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Forgot your password?" })).toBeNull();
    type("Email", "a@x.test");
    type("Password", "pw");
    press("Log in");
    await waitFor(() => expect(where()).toBe("/"));
    expect(client.signIn).toHaveBeenCalledWith("a@x.test", "pw");
  });

  it("locks Try Showcase while it waits, then frees it again", async () => {
    vi.stubEnv("VITE_SHOWCASE", "1");
    let answer = (_result: Result<null>) => {};
    open("/login", fakeClient({ tryAsGuest: vi.fn(() => new Promise<Result<null>>((done) => (answer = done))) }));
    const tryIt = screen.getByRole("button", { name: "Try Showcase" }) as HTMLButtonElement;
    fireEvent.click(tryIt);
    expect(tryIt.disabled).toBe(true);
    expect(screen.queryByRole("status")).toBeNull();
    answer(fail(503, "Try again in a moment."));
    await waitFor(() => expect(tryIt.disabled).toBe(false));
  });

  it("signs in as a new guest and opens Today", async () => {
    vi.stubEnv("VITE_SHOWCASE", "1");
    const client = fakeClient({ tryAsGuest: vi.fn(async () => ok(null)) });
    open("/login", client);
    fireEvent.click(screen.getByRole("button", { name: "Try Showcase" }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/"));
    expect(client.tryAsGuest).toHaveBeenCalledOnce();
  });
});

describe("the way in", () => {
  it("offers Log in and the trial under the sign-up form", () => {
    open("/signup");
    expect(screen.getByRole("heading", { level: 1, name: "Sign up" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("button", { name: "Try the whole app" })).toBeTruthy();
  });

  it.each([
    ["/login", "Log in"],
    ["/signup", "Sign up"],
    ["/forgot-password", "Reset your password"],
    ["/reset-password", "Choose a new password"],
    ["/reset-password?token=t", "Choose a new password"],
  ])("stands before the box of cards at %s", (path, title) => {
    const { container } = open(path);
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeTruthy();
    expect(container.querySelectorAll(".box-picture .grab-card").length).toBeGreaterThan(0);
  });

  it("is what the shell shows a visitor first", () => {
    expect(widgets.map((w) => w.slot)).toEqual(["welcome"]);
    const Welcome = widgets[0]!.component;
    const { container } = render(
      <ClientContext.Provider value={fakeClient()}>
        <MemoryRouter>
          <Welcome />
        </MemoryRouter>
      </ClientContext.Provider>,
    );
    expect(screen.getByRole("button", { name: "Sign up" })).toBeTruthy();
    expect(container.querySelectorAll(".box-picture .grab-card").length).toBeGreaterThan(0);
    expect(routes.map((route) => route.path)).not.toContain("/");
  });
});

describe("the trial of the whole app", () => {
  const openTrial = (start: () => Promise<void>, path = "/signup", active = false) =>
    render(
      <TrialContext.Provider value={{ active, start }}>
        <ClientContext.Provider value={fakeClient()}>
          <LevelsContext.Provider value={fakeLevels()}>
            <MemoryRouter initialEntries={[path]}>
              <Routes>{routes.map((r) => <Route key={r.path} path={r.path} element={<r.component />} />)}</Routes>
            </MemoryRouter>
          </LevelsContext.Provider>
        </ClientContext.Provider>
      </TrialContext.Provider>,
    );

  it.each(["/signup", "/login"])("starts at one press from %s, and takes no second press meanwhile", async (path) => {
    let begun = () => {};
    const start = vi.fn(() => new Promise<void>((done) => (begun = done)));
    openTrial(start, path);
    const enter = screen.getByRole<HTMLButtonElement>("button", { name: "Try the whole app" });
    expect(enter.disabled).toBe(false);
    press("Try the whole app");
    expect(start).toHaveBeenCalledOnce();
    expect(enter.disabled).toBe(true);
    begun();
    await waitFor(() => expect(enter.disabled).toBe(false));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says so when it cannot start, and clears that on the next try", async () => {
    const start = vi.fn(async () => {}).mockRejectedValueOnce(new Error("offline"));
    openTrial(start);
    press("Try the whole app");
    expect((await screen.findByRole("alert")).textContent).toBe("The trial could not start. Check your connection and try again.");
    press("Try the whole app");
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it.each(["/signup", "/login"])("is not offered at %s in showcase mode, which has its own guest login", (path) => {
    vi.stubEnv("VITE_SHOWCASE", "1");
    openTrial(async () => {}, path);
    expect(screen.queryByRole("button", { name: "Try the whole app" })).toBeNull();
    vi.unstubAllEnvs();
  });

  it("shows settings in place of the account page, because a trial has no account", async () => {
    openTrial(async () => {}, "/account", true);
    expect(await screen.findByRole("region", { name: "Study" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Account" })).toBeNull();
  });
});

describe("log in", () => {
  it("goes home after a good login", async () => {
    const client = open("/login");
    type("Email", "a@x.test");
    type("Password", "pw");
    press("Log in");
    await waitFor(() => expect(where()).toBe("/"));
    expect(client.signIn).toHaveBeenCalledWith("a@x.test", "pw");
  });

  it("returns to the screen that sent the visitor here, and only to a screen of this app", async () => {
    const logIn = async (path: string, to: string) => {
      open(path);
      type("Email", "a@x.test");
      type("Password", "pw");
      press("Log in");
      await waitFor(() => expect(where()).toBe(to));
      cleanup();
    };
    await logIn(`/login?next=${encodeURIComponent("/learn?level=n3")}`, "/learn?level=n3");
    await logIn(`/login?next=${encodeURIComponent("//elsewhere.test/x")}`, "/");
    await logIn(`/login?next=${encodeURIComponent("https://elsewhere.test/")}`, "/");
  });

  it("stays on the form with the one failure message", async () => {
    open("/login", fakeClient({ signIn: vi.fn(async () => fail(401, "email or password is wrong")) }));
    type("Email", "a@x.test");
    type("Password", "bad");
    press("Log in");
    expect((await screen.findByRole("alert")).textContent).toBe("email or password is wrong");
    expect(where()).toBe("/login");
  });

  it("tells a Learner who just verified or reset to log in", () => {
    open("/login?verified=1");
    expect(screen.getByRole("status").textContent).toContain("Email verified");
    cleanup();
    open("/login?reset=1");
    expect(screen.getByRole("status").textContent).toContain("Password changed");
  });

  it("links to sign-up and to password reset", () => {
    open("/login");
    expect(screen.getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/signup");
    expect(screen.getByRole("link", { name: "Forgot your password?" }).getAttribute("href")).toBe("/forgot-password");
  });
});

describe("password reset", () => {
  it("always answers 'if that address has an account'", async () => {
    const client = open("/forgot-password");
    type("Email", "who@x.test");
    press("Send the link");
    expect((await screen.findByRole("status")).textContent).toBe("If that address has an account, we sent a link.");
    expect(client.requestPasswordReset).toHaveBeenCalledWith("who@x.test");
  });

  it("sets the new password with the token from the link and then asks for a login", async () => {
    const client = open("/reset-password?token=abc");
    type("New password", "another long passphrase");
    press("Change password");
    await waitFor(() => expect(where()).toBe("/login?reset=1"));
    expect(client.resetPassword).toHaveBeenCalledWith("abc", "another long passphrase");
  });

  it("shows no form for a link without a token", () => {
    open("/reset-password");
    expect(screen.getByRole("alert").textContent).toContain("not valid");
    expect(screen.queryByLabelText("New password")).toBeNull();
    expect(screen.getByRole("link", { name: "Reset your password" }).getAttribute("href")).toBe("/forgot-password");
  });

  it("keeps the form and shows the message when the link no longer works", async () => {
    open("/reset-password?token=old", fakeClient({ resetPassword: vi.fn(async () => fail(400, "invalid token")) }));
    type("New password", "another long passphrase");
    press("Change password");
    expect((await screen.findByRole("alert")).textContent).toBe("invalid token");
    expect(where()).toBe("/reset-password?token=old");
  });
});

describe("settings", () => {
  it("sends a visitor without a session to log in", async () => {
    open("/settings", fakeClient({ session: vi.fn(async () => ok(null)) }));
    await waitFor(() => expect(where()).toBe("/login"));
  });

  it("has Look, Study and Credits, no Save button, and leaves the account to its own page", async () => {
    open("/settings");
    await screen.findByLabelText("Show the English translation");
    expect(screen.getAllByRole("region").map((paper) => paper.getAttribute("aria-label"))).toEqual(["Look", "Study", "Credits"]);
    expect(screen.queryByRole("complementary", { name: "Devices" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
  });

  it("credits the dictionaries once, with a link to every source", async () => {
    open("/settings");
    const credits = within(await screen.findByRole("region", { name: "Credits" }));
    expect(credits.getByText(/property of the/).textContent).toContain("Electronic Dictionary Research and Development Group");
    expect(credits.getByRole("link", { name: "All sources and licences" }).getAttribute("href")).toBe("/credits");
  });
});

describe("the account page", () => {
  it("sends a visitor without a session to log in", async () => {
    open("/account", fakeClient({ session: vi.fn(async () => ok(null)) }));
    await waitFor(() => expect(where()).toBe("/login"));
  });

  it("puts Account and Devices on papers of their own", async () => {
    open("/account");
    const account = within(await screen.findByRole("region", { name: "Account" }));
    for (const name of ["Change email", "Change password", "Log out", "Delete my account"]) expect(account.getByRole("button", { name })).toBeTruthy();
    const devices = within(screen.getByRole("complementary", { name: "Devices" }));
    expect(await devices.findByText(/Firefox \(this device\)/)).toBeTruthy();
    expect(devices.getByRole("button", { name: "Log out everywhere" })).toBeTruthy();
    expect(devices.queryByRole("button", { name: "Log out" })).toBeNull();
  });

  it("shows the email and changes it", async () => {
    const client = open("/account");
    expect((await screen.findByText("a@x.test")).tagName).toBe("STRONG");
    type("New email", "new@x.test");
    press("Change email");
    await waitFor(() => expect(client.changeEmail).toHaveBeenCalledWith("new@x.test"));
    expect((await screen.findByText(/old one stays in use/)).getAttribute("role")).toBe("status");
  });

  it("changes the password and says the other sessions ended", async () => {
    const client = open("/account");
    await screen.findByText("a@x.test");
    type("Current password", "old");
    type(/^New password$/, "a long and unusual passphrase");
    press("Change password");
    await waitFor(() => expect(client.changePassword).toHaveBeenCalledWith("old", "a long and unusual passphrase"));
    expect((await screen.findByText(/other sessions ended/)).getAttribute("role")).toBe("status");
  });

  it("lists sessions, ends another one and offers no end button for this device", async () => {
    const client = open("/account");
    expect((await screen.findByText(/Firefox \(this device\)/)).textContent).toContain("2026-11-05");
    expect(screen.getAllByRole("button", { name: "End session" })).toHaveLength(1);
    press("End session");
    await waitFor(() => expect(client.endSession).toHaveBeenCalledWith("other"));
    expect(client.listSessions).toHaveBeenCalledTimes(2);
  });

  it("shows a session of an unknown device", async () => {
    open("/account", fakeClient({ listSessions: vi.fn(async () => ok([{ ...SESSIONS[1], userAgent: null }])) }));
    expect(await screen.findByText(/Unknown device/)).toBeTruthy();
  });

  it("logs out here, or everywhere, and goes to log in", async () => {
    const client = open("/account");
    await screen.findByText("a@x.test");
    press("Log out");
    await waitFor(() => expect(where()).toBe("/login"));
    expect(client.signOut).toHaveBeenCalled();
    cleanup();
    const again = open("/account");
    await screen.findByText("a@x.test");
    press("Log out everywhere");
    await waitFor(() => expect(again.signOutEverywhere).toHaveBeenCalled());
    await waitFor(() => expect(where()).toBe("/login"));
  });

  it("stays on the page when logging out fails", async () => {
    open("/account", fakeClient({ signOut: vi.fn(async () => fail(500, "down")) }));
    await screen.findByText("a@x.test");
    press("Log out");
    await new Promise((r) => setTimeout(r, 20));
    expect(where()).toBe("/account");
  });

  it("deletes the account with the password and goes to sign-up", async () => {
    const client = open("/account");
    await screen.findByText("a@x.test");
    type("Password to confirm", "pw");
    press("Delete my account");
    await waitFor(() => expect(where()).toBe("/signup"));
    expect(client.deleteAccount).toHaveBeenCalledWith("pw");
  });

  it("keeps the account and shows the message when the password is wrong", async () => {
    open("/account", fakeClient({ deleteAccount: vi.fn(async () => fail(400, "invalid password")) }));
    await screen.findByText("a@x.test");
    type("Password to confirm", "bad");
    press("Delete my account");
    expect((await screen.findByText("invalid password")).getAttribute("role")).toBe("alert");
    expect(where()).toBe("/account");
  });
});

describe("preferences", () => {
  it("shows no preferences until they load", async () => {
    open("/settings", fakeClient({ preferences: vi.fn(async () => fail(401, "log in first")) }));
    await screen.findByRole("region", { name: "Study" });
    expect(screen.queryByRole("group", { name: /Preferences/ })).toBeNull();
  });

  it("saves each change at once and shows what the server kept", async () => {
    const client = open("/settings");
    await screen.findByLabelText("New words");
    fireEvent.click(screen.getByLabelText("Off"));
    await waitFor(() => expect(client.changePreferences).toHaveBeenCalledWith({ furigana: "off" }));
    expect(((await screen.findByLabelText("Off")) as HTMLInputElement).checked).toBe(true);
    expect((await screen.findByText("Saved.")).getAttribute("role")).toBe("status");

    fireEvent.click(screen.getByLabelText("Turn romaji into kana as I type"));
    await waitFor(() => expect(client.changePreferences).toHaveBeenCalledTimes(2));
    expect(client.changePreferences).toHaveBeenCalledWith({ convertRomaji: false });
  });

  it("saves the batch size, and ignores an emptied field", async () => {
    const client = open("/settings");
    const batch = (await screen.findByLabelText("Cards in a Learn batch")) as HTMLInputElement;
    expect([batch.min, batch.max]).toEqual(["1", "20"]);
    type("Cards in a Learn batch", "8");
    await waitFor(() => expect(client.changePreferences).toHaveBeenCalledWith({ batchSize: 8 }));
    type("Cards in a Learn batch", "");
    expect(client.changePreferences).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["New cards a day", "newPerDay", "100"],
    ["Reviews a day", "reviewsPerDay", "1000"],
  ])("has no limit for %s until one is typed, and none again when it is emptied", async (label, key, max) => {
    const client = open("/settings");
    const field = (await screen.findByLabelText(label)) as HTMLInputElement;
    expect([field.value, field.placeholder, field.min, field.max]).toEqual(["", "No limit", "1", max]);
    type(label, "5");
    type(label, "50");
    expect(field.value).toBe("50");
    type(label, "");
    await waitFor(() => expect(client.changePreferences.mock.calls).toEqual([[{ [key]: 5 }], [{ [key]: 50 }], [{ [key]: null }]]));
  });

  it("sends one change at a time, so the last one typed is the one kept", async () => {
    const answers: (() => void)[] = [];
    const client = open("/settings", fakeClient({ changePreferences: vi.fn((change: object) => new Promise((done) => answers.push(() => done(ok({ ...PREFS, ...change }))))) }));
    await screen.findByLabelText("Reviews a day");
    type("Reviews a day", "5");
    type("Reviews a day", "50");
    await waitFor(() => expect(client.changePreferences).toHaveBeenCalledTimes(1));
    answers[0]!();
    await waitFor(() => expect(client.changePreferences).toHaveBeenCalledTimes(2));
    expect((screen.getByLabelText("Reviews a day") as HTMLInputElement).value).toBe("50");
  });

  it("offers a new story every 3 or every 5 batches and saves the choice", async () => {
    const client = open("/settings");
    const group = within(await screen.findByRole("radiogroup", { name: "A new story" }));
    const options = () => (group.getAllByRole("radio") as HTMLInputElement[]).map((r) => [r.labels![0]!.textContent, r.checked]);
    expect(options()).toEqual([
      ["Every 3 batches", true],
      ["Every 5 batches", false],
    ]);
    fireEvent.click(group.getByLabelText("Every 5 batches"));
    await screen.findByText("Saved.");
    expect(client.changePreferences.mock.calls).toEqual([[{ batchTextEvery: 5 }]]);
    expect(options().map(([, checked]) => checked)).toEqual([false, true]);
  });

  it("never lets both explanations be off", async () => {
    const client = open("/settings");
    const english = (await screen.findByLabelText("Show the English translation")) as HTMLInputElement;
    const japanese = screen.getByLabelText("Show the Japanese explanation") as HTMLInputElement;
    expect([english.checked, japanese.checked]).toEqual([true, false]);
    expect(english.disabled).toBe(true);

    fireEvent.click(japanese);
    await waitFor(() => expect(client.changePreferences).toHaveBeenCalledWith({ explanations: "both" }));
    await waitFor(() => expect(english.disabled).toBe(false));
    expect(japanese.disabled).toBe(false);

    fireEvent.click(english);
    await waitFor(() => expect(client.changePreferences).toHaveBeenCalledWith({ explanations: "japanese" }));
    await waitFor(() => expect(japanese.disabled).toBe(true));
  });

  it("does not save a change that would turn both off", async () => {
    const client = open("/settings");
    const english = (await screen.findByLabelText("Show the English translation")) as HTMLInputElement;
    fireEvent.click(english);
    await new Promise((r) => setTimeout(r, 20));
    expect(client.changePreferences).not.toHaveBeenCalled();
  });

  it("shows the server's message when a change is refused", async () => {
    open("/settings", fakeClient({ changePreferences: vi.fn(async () => fail(400, "those preferences are not valid")) }));
    fireEvent.click(await screen.findByLabelText("Off"));
    expect((await screen.findByText("those preferences are not valid")).getAttribute("role")).toBe("alert");
    expect((screen.getByLabelText("New words") as HTMLInputElement).checked).toBe(true);
  });
});

describe("deviceName", () => {
  it("names the browser and system instead of printing the user-agent string", () => {
    expect(deviceName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36")).toBe("Chrome on Windows");
    expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1")).toBe("Safari on iOS");
    expect(deviceName("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36 Edg/130.0")).toBe("Edge on Android");
    expect(deviceName("curl/8.0")).toBe("Unknown device");
  });
});

describe("Active Levels", () => {
  it("shows the saved levels, ticked, with Unlevelled last", async () => {
    open("/settings", fakeClient(), fakeLevels(["N4", "unlevelled"]));
    const group = await screen.findByRole("group", { name: "Active Levels" });
    const boxes = within(group).getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.map((b) => b.parentElement!.textContent)).toEqual(["N5", "N4", "N3", "N2", "N1", "Unlevelled"]);
    expect(boxes.map((b) => b.checked)).toEqual([false, true, false, false, false, true]);
  });

  it("saves each change at once, easiest first, and shows what the server kept", async () => {
    const levels = fakeLevels(["N5"]);
    open("/settings", fakeClient(), levels);
    fireEvent.click(await screen.findByLabelText("N3"));
    await waitFor(() => expect(levels.save).toHaveBeenLastCalledWith(["N5", "N3"]));
    await waitFor(() => expect((screen.getByLabelText("N3") as HTMLInputElement).checked).toBe(true));
    fireEvent.click(screen.getByLabelText("N4"));
    await waitFor(() => expect(levels.save).toHaveBeenLastCalledWith(["N5", "N4", "N3"]));
    expect(((await screen.findByLabelText("N4")) as HTMLInputElement).checked).toBe(true);
    expect((await screen.findAllByText("Saved."))[0]!.getAttribute("role")).toBe("status");
  });

  it("cannot turn the last level off", async () => {
    const levels = fakeLevels(["N2"]);
    open("/settings", fakeClient(), levels);
    expect(((await screen.findByLabelText("N2")) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("N1"));
    await waitFor(() => expect(levels.save).toHaveBeenCalledWith(["N2", "N1"]));
    expect(((await screen.findByLabelText("N2")) as HTMLInputElement).disabled).toBe(false);
  });

  it("shows the server's message when saving fails, and keeps the old levels", async () => {
    const levels = { ...fakeLevels(["N5"]), save: vi.fn(async () => fail(500, "down")) };
    open("/settings", fakeClient(), levels);
    fireEvent.click(await screen.findByLabelText("N4"));
    expect((await screen.findByRole("alert")).textContent).toBe("down");
    expect((screen.getByLabelText("N4") as HTMLInputElement).checked).toBe(false);
  });

  it("shows none until they load", async () => {
    open("/settings", fakeClient(), { ...fakeLevels(), get: vi.fn(async () => fail(401, "log in first")) });
    await screen.findByRole("region", { name: "Study" });
    expect(screen.queryByRole("group", { name: "Active Levels" })).toBeNull();
  });
});

describe("the copy a visitor reads", () => {
  it("speaks of grammar and stories, and of no Kanji, Words or listening", () => {
    const Welcome = widgets[0]!.component;
    const { container } = render(
      <ClientContext.Provider value={fakeClient()}>
        <MemoryRouter>
          <Welcome />
        </MemoryRouter>
      </ClientContext.Provider>,
    );
    const text = container.textContent!;
    expect(text).toContain("Sign up");
    expect(text).not.toMatch(/kanji|listening|vocab/i);
  });
});
