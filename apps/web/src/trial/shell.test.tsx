// why: these tests render React, which needs a DOM; @vitest-environment happy-dom
import type { Slice } from "@ibbun/slice";
import { useTrial } from "@ibbun/ui";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { Link, MemoryRouter, useLocation, useNavigate } from "react-router";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "../App.tsx";
import { buildShell } from "../slices.ts";
import { client } from "../who.ts";
import { inAppPath } from "./use-trial-shell.ts";

beforeAll(() => {
  Reflect.deleteProperty(Element.prototype, "animate");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const learner = { learnerId: "l", email: "trial@ibbun.invalid", role: "learner" as const };

const Door = () => {
  const { start } = useTrial();
  return <button onClick={() => void start().catch(() => {})}>start</button>;
};
const Study = () => {
  const [count, setCount] = useState(0);
  return (
    <>
      <button onClick={() => setCount(count + 1)}>count {count}</button>
      <a href="/study">again</a>
      <a href="/signup">leave</a>
      <Link to="/study">soft</Link>
    </>
  );
};
const slice: Slice = {
  name: "study",
  web: async () => ({
    routes: [
      { path: "/signup", component: Door },
      { path: "/study", component: Study },
    ],
    widgets: [{ slot: "home", component: () => <a href="/study">study</a> }],
  }),
};

const Where = () => <output>{useLocation().pathname}</output>;
let go: ReturnType<typeof useNavigate>;
const Steer = () => {
  go = useNavigate();
  return null;
};

const open = async (from = "/signup", openTrial = async () => {}) => {
  vi.spyOn(client, "session").mockResolvedValue({ ok: true, data: learner });
  const port = { open: vi.fn(openTrial), leave: vi.fn() };
  const shell = await buildShell([slice]);
  render(
    <MemoryRouter initialEntries={[from]}>
      <App shell={shell} trial={port} />
      <Where />
      <Steer />
    </MemoryRouter>,
  );
  await waitFor(() => expect(client.session).toHaveBeenCalled());
  return port;
};
const where = () => document.querySelector("output")!.textContent;
const notice = () => screen.queryByRole("complementary", { name: "Trial" });
const begin = async () => {
  fireEvent.click(screen.getByRole("button", { name: "start" }));
  await waitFor(() => expect(notice()).toBeTruthy());
};

describe("the shell during a trial", () => {
  it("opens it, goes to Today and keeps the notice with its way to sign up on every screen", async () => {
    const port = await open();
    expect(notice()).toBeNull();
    await begin();
    expect(port.open).toHaveBeenCalledOnce();
    expect(port.leave).not.toHaveBeenCalled();
    expect(where()).toBe("/");
    expect(notice()!.textContent).toContain("You're trying ibbun. Nothing is saved.");
    expect(screen.getByRole("link", { name: "Sign up to keep progress" }).getAttribute("href")).toBe("/signup");
    fireEvent.click(await screen.findByRole("link", { name: "study" }));
    await waitFor(() => expect(where()).toBe("/study"));
    expect(notice()).toBeTruthy();
  });

  it("stays out when it cannot open", async () => {
    await open("/signup", async () => {
      throw new Error("offline");
    });
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "start" })));
    expect(where()).toBe("/signup");
    expect(notice()).toBeNull();
  });

  it("starts a screen over on a link that would reload it, and not on a router link", async () => {
    await open();
    await begin();
    act(() => void go("/study"));
    fireEvent.click(await screen.findByRole("button", { name: "count 0" }));
    fireEvent.click(screen.getByRole("link", { name: "soft" }));
    expect(screen.getByRole("button", { name: "count 1" })).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "again" }));
    expect(await screen.findByRole("button", { name: "count 0" })).toBeTruthy();
  });

  it("leaves for real on an account screen, reached by going back or typed in the app", async () => {
    const port = await open();
    await begin();
    act(() => void go("/signup?x=1"));
    await waitFor(() => expect(port.leave).toHaveBeenCalledWith("/signup?x=1"));
  });

  it("calls logging out what it is, and ends the trial without asking the server", async () => {
    const signOut = vi.spyOn(client, "signOut");
    const port = await open();
    await begin();
    const account = await screen.findByRole("button", { name: "Account: Trying ibbun" });
    fireEvent.keyDown(account, { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "End trial" }));
    expect(port.leave).toHaveBeenCalledWith("/");
    expect(signOut).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Where to/ }));
    expect(await screen.findByRole("option", { name: "End trial" })).toBeTruthy();
  });

  it("does not touch links outside a trial", async () => {
    await open("/study");
    const link = await screen.findByRole("link", { name: "again" });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    const seen = vi.fn((e: Event) => e.preventDefault());
    window.addEventListener("click", seen, { once: true });
    link.dispatchEvent(click);
    expect(seen.mock.calls[0]![0].defaultPrevented).toBe(true);
    expect(seen).toHaveBeenCalledOnce();
    expect(where()).toBe("/study");
  });

  it("has no trial when the page gives none", async () => {
    vi.spyOn(client, "session").mockResolvedValue({ ok: true, data: null });
    const shell = await buildShell([slice]);
    render(
      <MemoryRouter initialEntries={["/signup"]}>
        <App shell={shell} />
      </MemoryRouter>,
    );
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "start" })));
    expect(notice()).toBeNull();
  });
});

describe("which clicks stay in the app", () => {
  const ORIGIN = "https://ibbun.example";
  const click = (html: string, init: MouseEventInit = {}, prevented = false) => {
    document.body.innerHTML = html;
    let path: string | null = "unset";
    const read = (e: MouseEvent) => {
      if (prevented) e.preventDefault();
      path = inAppPath(e, ORIGIN);
      e.preventDefault();
    };
    document.addEventListener("click", read, { once: true });
    document.querySelector("i")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init }));
    return path;
  };
  const link = (href: string, more = "") => `<a href="${href}" ${more}><i>x</i></a>`;
  afterEach(() => void (document.body.innerHTML = ""));

  it("keeps the whole address of a link into the app", () => {
    expect(click(link(`${ORIGIN}/learn?now=1#top`))).toBe("/learn?now=1#top");
  });

  it.each([
    ["another site", link("https://other.example/learn"), {}],
    ["sign up", link(`${ORIGIN}/signup`), {}],
    ["log in", link(`${ORIGIN}/login`), {}],
    ["a new tab", link(`${ORIGIN}/learn`, 'target="_blank"'), {}],
    ["a download", link(`${ORIGIN}/learn`, "download"), {}],
    ["no link", "<i>x</i>", {}],
    ["the middle button", link(`${ORIGIN}/learn`), { button: 1 }],
    ["Ctrl", link(`${ORIGIN}/learn`), { ctrlKey: true }],
    ["Meta", link(`${ORIGIN}/learn`), { metaKey: true }],
    ["Shift", link(`${ORIGIN}/learn`), { shiftKey: true }],
    ["Alt", link(`${ORIGIN}/learn`), { altKey: true }],
  ])("leaves %s to the browser", (_, html, init) => {
    expect(click(html, init)).toBeNull();
  });

  it("leaves a click someone already handled alone", () => {
    expect(click(link(`${ORIGIN}/learn`), {}, true)).toBeNull();
  });
});
