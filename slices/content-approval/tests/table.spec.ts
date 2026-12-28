import { expect, test, type Page } from "@playwright/test";
import { faintTexts, LOOKS, misfits, movingParts, openIn, shoot, SIZES } from "../../../e2e/tests/karuta-checks.ts";

const id = (n: number) => `${n}1111111-1111-4111-8111-111111111111`;
const entry = (n: number, reason: string, over: object = {}) => ({
  id: id(n), reason, lane: "reviewer", recordId: id(n), importRunId: null, generationRunId: null, generationRequestId: null, detail: null, resolved: false, at: "2026-11-06T10:00:00Z", ...over,
});
const entries = [
  entry(1, "escalated"),
  entry(2, "answer flag", { detail: { reviewId: id(7), facet: "production", input: "駅から遠いアパートは駅に近いアパートより家賃がずっと安い" } }),
  entry(3, "generation failed", { lane: "supervisor", generationRequestId: id(8) }),
];
const role = { mean: 0.0034, p90: 0.0049, inputTokens: 3200, outputTokens: 1800 };
const confidence = {
  range: "7d", confidence: { texts: 40, pending: 2, shares: { high: 0.6, medium: 0.2, low: 0.2 } }, withoutText: 3, lowShareThreshold: 0.1, lowOverThreshold: true,
  cost: { texts: 38, unsplitRuns: 4, total: { mean: 0.0051, p90: 0.0072 }, writer: role, reviewer: role },
};
const sample = (n: number, reason: string, text: string) => ({
  id: id(n), kind: "example", reason, status: "pending", note: null, record: { table: "example", id: id(n) }, model: "deepseek-v3.2", rubricVersion: "example/v2", at: "2026-11-07T10:00:00Z", versions: [{ id: id(n), version: 1 }], text, translation: "Apartments far from the station are popular with students because the rent is much lower.",
});
const kind = (name: string, paused = false) => ({ kind: name, paused, calibrationLeft: paused ? 0 : 12, sampled: 50, errorRate: 0.12 });
const spotChecks = {
  kinds: [kind("example", true), kind("japanese-explanation"), kind("grammar-fields", true), kind("practice-text")],
  samples: [sample(4, "held", "駅から遠いアパートは、駅に近いアパートより家賃がずっと安いので、学生に人気があります。"), sample(5, "random", "水を飲む。")],
};

const SCREENS = [
  { name: "approval", path: "/admin/content-approval", title: "Content Approval", shows: "Answer flagged by a Learner" },
  { name: "spot-checks", path: "/admin/content-approval/spot-checks", title: "Spot-checks", shows: "水を飲む。" },
];

const serve = async (page: Page) => {
  await page.route("**/api/content-approval/queue?*", (route) => route.fulfill({ json: { reasons: entries.map((e) => e.reason), entries } }));
  await page.route("**/api/content-approval/confidence?*", (route) => route.fulfill({ json: confidence }));
  await page.route("**/api/content-approval/sampling/spot-checks", (route) => route.fulfill({ json: spotChecks }));
};

const open = async (page: Page, screen: (typeof SCREENS)[number], look?: (typeof LOOKS)[number]) => {
  await serve(page);
  await openIn(page, screen.path, look);
  await expect(page.getByRole("listitem").getByText(screen.shows)).toBeVisible();
};

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });
    for (const screen of SCREENS) {
      test(`${screen.title} fits`, async ({ page }) => {
        await open(page, screen);
        await shoot(page, `${screen.name}-${viewport.width}`);
        expect(await misfits(page)).toEqual([]);
      });
    }
  });
}

for (const look of LOOKS) {
  test(`every text on the Approval screens is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    for (const screen of SCREENS) {
      await open(page, screen, look);
      await shoot(page, `${screen.name}-${look.palette}-${look.mode}`);
      expect(await faintTexts(page), screen.path).toEqual([]);
    }
  });
}

test("nothing on the Approval screens moves under reduced motion, a dealt-with entry included", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await serve(page);
  await page.route("**/resolve", (route) => route.fulfill({ json: {} }));
  for (const { path, title } of SCREENS) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    expect(await movingParts(page)).toEqual([]);
  }
  await page.goto(SCREENS[0]!.path);
  await page.getByRole("button", { name: "Resolve" }).first().click();
  await expect(page.locator("[data-leaving]")).toHaveCount(1);
  expect(await movingParts(page)).toEqual([]);
});

test("a Learner is told that the queue and the spot-checks are for supervisors", async ({ page }) => {
  for (const { path } of SCREENS) {
    await page.goto(path);
    await expect(page.getByRole("alert").first()).toHaveText("Supervisors only.");
  }
});

test.describe("as the supervisor", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("both Supervisor screens open from the account menu", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("supervisor@ibbun.test");
    await page.getByLabel("Password").fill(process.env.SEED_SUPERVISOR_PASSWORD ?? "supervisor-password");
    await page.getByRole("button", { name: "Log in" }).click();
    for (const [entry, title] of [["Approval", "Content Approval"], ["Import", "Import Runs"]] as const) {
      await page.getByRole("button", { name: /^Account:/ }).click();
      await page.getByRole("menuitem", { name: entry }).click();
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
    }
  });
});
