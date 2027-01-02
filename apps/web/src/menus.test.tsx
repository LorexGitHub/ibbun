// why: these tests render React, which needs a DOM; @vitest-environment happy-dom
import type { CurrentLearner } from "@ibbun/learner/client";
import type { NavEntry } from "@ibbun/slice";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TrialContext } from "@ibbun/ui";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "./AccountMenu.tsx";

afterEach(cleanup);

const nav: NavEntry[] = [
  { label: "Reviews", path: "/reviews", place: "study", blurb: "Answer what's due.", glyph: "復" },
  { label: "Library", path: "/browse", place: "library", blurb: "Look up any kanji." },
  { label: "Settings", path: "/settings", place: "account", blurb: "Email and password." },
  { label: "Approval", path: "/admin/content-approval", place: "supervisor", blurb: "Check drafts." },
];

const as = (role: "learner" | "supervisor"): CurrentLearner => ({ learnerId: "x", email: `${role}@x.test`, role });
const LEARNER = as("learner");

const Address = () => <output data-testid="address">{useLocation().pathname}</output>;

const openAccountMenu = (learner: CurrentLearner, entries: NavEntry[], onSignOut = () => {}) => {
  render(
    <MemoryRouter>
      <AccountMenu learner={learner} nav={entries} onSignOut={onSignOut} />
      <Address />
    </MemoryRouter>,
  );
  fireEvent.keyDown(screen.getByRole("button", { name: /Account/ }), { key: "Enter" });
  return screen.getByRole("menu");
};

describe("the account menu", () => {
  it("leads to the account page first, then to the other account screens", () => {
    openAccountMenu(as("learner"), nav.slice(0, 3));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Account", "Settings", "Log out"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Account" }));
    expect(screen.getByTestId("address").textContent).toBe("/account");
  });

  it("offers no account page in a trial, which has no account", () => {
    render(
      <TrialContext.Provider value={{ active: true, start: async () => {} }}>
        <MemoryRouter>
          <AccountMenu learner={LEARNER} nav={nav.slice(0, 3)} onSignOut={() => {}} />
        </MemoryRouter>
      </TrialContext.Provider>,
    );
    fireEvent.keyDown(screen.getByRole("button", { name: "Account: Trying ibbun" }), { key: "Enter" });
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Settings", "End trial"]);
  });

  it("lists the account screens and logs out, under the Learner's email", () => {
    const signOut = vi.fn();
    const menu = openAccountMenu(as("learner"), nav.slice(0, 3), signOut);
    expect(menu.textContent).toContain("learner@x.test");
    expect(screen.getByRole("menuitem", { name: "Settings" })).toBeTruthy();
    expect(screen.queryByText("Supervisor")).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Log out" }));
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("shows the Learner's initial on its button, and no heading over the account screens", () => {
    openAccountMenu(as("learner"), nav.slice(0, 3));
    expect(screen.getByRole("button", { name: /Account/ }).textContent).toBe("L");
    expect(document.querySelectorAll(".menu-heading")).toHaveLength(0);
  });

  it("leaves the rest of the page usable while it is open", () => {
    openAccountMenu(as("learner"), nav.slice(0, 3));
    expect(document.body.style.pointerEvents).toBe("");
  });

  it("adds the Supervisor screens under their own heading", () => {
    openAccountMenu(as("supervisor"), nav);
    expect(screen.getByText("Supervisor")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Approval" })).toBeTruthy();
  });
});
