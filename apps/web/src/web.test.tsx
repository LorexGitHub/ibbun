import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { Slice } from "@ibbun/slice";
import { App, Slot } from "./App.tsx";
import type { Who } from "./places.ts";
import { buildShell, discoverSlices } from "./slices.ts";

const modules = import.meta.glob<{ default: Slice }>("../../../scripts/fixtures/root/slices/*/register.ts", {
  eager: true,
});

describe("web shell", () => {
  it("discovers slices with a glob import and builds nav, routes and widgets from them", async () => {
    const shell = await buildShell(discoverSlices(modules));
    expect(shell.nav).toEqual([{ label: "Sample", path: "/sample", place: "practice", blurb: "A sample screen." }]);
    expect(shell.routes.map((r) => r.path)).toEqual(["/sample"]);
    expect(shell.widgets.map((w) => w.slot)).toEqual(["dashboard"]);
  });

  it("shows the slice's screen at its route and a link to its place on the rail", async () => {
    const library: Slice = { name: "library", nav: { label: "Library", path: "/browse", place: "library", blurb: "Look it up.", glyph: "辞" } };
    const shell = await buildShell(discoverSlices({ ...modules, library: { default: library } }));
    const html = renderToString(
      <StaticRouter location="/sample">
        <App shell={shell} initialWho={{ state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } }} />
      </StaticRouter>,
    );
    expect(html).toContain("sample screen");
    expect(html).toMatch(/<nav[^>]*aria-label="Main"/);
    expect(html).toContain('href="/browse"');
  });

  it("keeps the Where to? field in the bar for a Learner and a visitor", async () => {
    const shell = await buildShell(discoverSlices(modules));
    const at = (who: Who) =>
      renderToString(
        <StaticRouter location="/sample">
          <App shell={shell} initialWho={who} />
        </StaticRouter>,
      );
    expect(at({ state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } })).toContain('class="where-to"');
    expect(at({ state: "out" })).toContain('class="where-to"');
  });

  it.each(["/", "/login", "/signup", "/forgot-password", "/reset-password"])("leaves the Where to? field out at %s", async (location) => {
    const shell = await buildShell(discoverSlices(modules));
    const html = renderToString(
      <StaticRouter location={location}>
        <App shell={shell} initialWho={{ state: "out" }} />
      </StaticRouter>,
    );
    expect(html).not.toContain('class="where-to"');
  });

  it("welcomes a visitor with a way to sign up and log in instead of an empty Today", async () => {
    const shell = await buildShell(discoverSlices(modules));
    const html = renderToString(
      <StaticRouter location="/">
        <App shell={shell} initialWho={{ state: "out" }} />
      </StaticRouter>,
    );
    expect(html).toContain('href="/signup"');
    expect(html).toContain('href="/login"');
    expect(html).toContain("What&#x27;s inside");
  });

  it("gives a visitor the screen a slice registered as the welcome, in place of its own line", async () => {
    const door: Slice = { name: "door", web: async () => ({ widgets: [{ slot: "welcome", component: () => <p>the way in</p> }] }) };
    const shell = await buildShell(discoverSlices({ ...modules, door: { default: door } }));
    const home = (who: Who) =>
      renderToString(
        <StaticRouter location="/">
          <App shell={shell} initialWho={who} />
        </StaticRouter>,
      );
    const visitor = home({ state: "out" });
    expect(visitor).toContain("the way in");
    expect(visitor).not.toContain("One sentence at a time.");
    expect(visitor).toContain("What&#x27;s inside");
    expect(visitor).toContain("Learn Japanese grammar card by card, then read stories that use it.");
    expect(home({ state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } })).not.toContain("the way in");
  });

  it("keeps its own line for a visitor when no slice registered a welcome", async () => {
    const shell = await buildShell(discoverSlices(modules));
    const html = renderToString(
      <StaticRouter location="/">
        <App shell={shell} initialWho={{ state: "out" }} />
      </StaticRouter>,
    );
    expect(html).toContain("One sentence at a time.");
  });

  it("shows the rail only to a logged-in Learner", async () => {
    const library: Slice = { name: "library", nav: { label: "Library", path: "/browse", place: "library", blurb: "Look it up.", glyph: "辞" } };
    const shell = await buildShell(discoverSlices({ ...modules, library: { default: library } }));
    const at = (who: Who) =>
      renderToString(
        <StaticRouter location="/sample">
          <App shell={shell} initialWho={who} />
        </StaticRouter>,
      );
    expect(at({ state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } })).toMatch(/<nav[^>]*aria-label="Main"/);
    expect(at({ state: "out" })).not.toMatch(/<nav[^>]*aria-label="Main"/);
    expect(at({ state: "loading" })).not.toMatch(/<nav[^>]*aria-label="Main"/);
  });

  it("swaps the map for a way back to Today inside a session", async () => {
    const session: Slice = { name: "drill", nav: { label: "Drill", path: "/drill", place: "study", blurb: "Drill.", glyph: "練", session: true } };
    const shell = await buildShell(discoverSlices({ ...modules, drill: { default: session } }));
    const html = renderToString(
      <StaticRouter location="/drill">
        <App shell={shell} initialWho={{ state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } }} />
      </StaticRouter>,
    );
    expect(html).toContain("Done");
    expect(html).not.toContain('href="/sample"');
    expect(html).not.toContain('class="where-to"');
    expect(html).toContain('id="session-count"');
    expect(html).not.toContain('<nav aria-label="Main"');
  });

  it("frames a session with the way out and the count, and no dictionary credit", async () => {
    const session: Slice = { name: "drill", nav: { label: "Drill", path: "/drill", place: "study", blurb: "Drill.", glyph: "練", session: true } };
    const shell = await buildShell(discoverSlices({ ...modules, drill: { default: session } }));
    const html = renderToString(
      <StaticRouter location="/drill">
        <App shell={shell} initialWho={{ state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } }} />
      </StaticRouter>,
    );
    expect(html).toContain('class="karuta"');
    for (const part of ["Done", 'id="session-count"']) expect(html).toContain(part);
    expect(html).not.toContain("Electronic Dictionary Research and Development Group");
  });

  it("leaves the dictionary credit to Settings", async () => {
    const shell = await buildShell(discoverSlices(modules));
    const html = renderToString(
      <StaticRouter location="/nowhere">
        <App shell={shell} />
      </StaticRouter>,
    );
    expect(html).not.toContain("Electronic Dictionary Research and Development Group");
  });

  it("shows the welcome only to a visitor, and nothing while the session is unknown", async () => {
    const shell = await buildShell(discoverSlices(modules));
    const home = (who: Who) =>
      renderToString(
        <StaticRouter location="/">
          <App shell={shell} initialWho={who} />
        </StaticRouter>,
      );
    const learner: Who = { state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } };
    expect(home({ state: "out" })).toContain("What&#x27;s inside");
    expect(home(learner)).not.toContain("What&#x27;s inside");
    expect(home({ state: "loading" })).not.toContain("What&#x27;s inside");
    expect(home({ state: "loading" })).not.toContain('href="/signup"');
  });

  it("renders the widgets a slice registered for a slot", async () => {
    const shell = await buildShell(discoverSlices(modules));
    expect(renderToString(<Slot shell={shell} name="dashboard" />)).toContain("sample widget");
    expect(renderToString(<Slot shell={shell} name="other" />)).toBe("");
  });
});
