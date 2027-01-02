// why: @vitest-environment happy-dom renders React
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { setLanguage } from "@ibbun/ui";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import type { Who } from "./places.ts";
import type { Shell } from "./slices.ts";
import { t } from "./words.ts";

const learner: Who = { state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } };

beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })));
afterEach(() => {
  cleanup();
  setLanguage("en");
  vi.unstubAllGlobals();
});

const Screen = () => <p>{t("Reviews")}</p>;

const shell: Shell = {
  nav: [
    { path: "/", label: "Today", blurb: "Now.", place: "home", glyph: "今", ja: { label: "今日", blurb: "いま。" } },
    { path: "/learn", label: "Learn", blurb: "New.", place: "study", glyph: "新", ja: { label: "習う", blurb: "新しい札。" } },
    { path: "/settings", label: "Settings", blurb: "Yours.", place: "account", ja: { label: "設定", blurb: "自分用。" } },
  ],
  routes: [{ path: "/learn", component: Screen }],
  widgets: [{ slot: "home", component: Screen }],
};

const open = (path: string, who: Who) => render(<MemoryRouter initialEntries={[path]}><App shell={shell} initialWho={who} /></MemoryRouter>);

const flip = () => fireEvent.click(screen.getByRole("switch", { name: "日本語" }));

it("turns the open screen and the rail to Japanese from the rail", () => {
  open("/learn", learner);
  expect(screen.getByText("Reviews")).toBeTruthy();
  flip();
  expect(screen.getByText("復習")).toBeTruthy();
  expect(within(screen.getByRole("navigation", { name: "メイン" })).getByRole("link", { name: "習う" })).toBeTruthy();
  flip();
  expect(screen.getByText("Reviews")).toBeTruthy();
});

it("opens the account menu in Japanese", () => {
  open("/learn", learner);
  flip();
  fireEvent.keyDown(screen.getByRole("button", { name: "アカウント：l@x.test" }), { key: "Enter" });
  expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["アカウント", "設定", "ログアウト"]);
});

it("offers the switch before logging in", () => {
  open("/", { state: "out" });
  flip();
  expect(screen.getByText("できること")).toBeTruthy();
});
