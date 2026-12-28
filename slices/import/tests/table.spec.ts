import { expect, test, type Page } from "@playwright/test";
import { faintTexts, LOOKS, misfits, movingParts, openIn, shoot, SIZES } from "../../../e2e/tests/karuta-checks.ts";

const id = (n: number) => `6b0d2c1e-3f4a-4b5c-8d6e-7f8091a2b3c${n}`;
const run = (n: number, dataset: string, over: object = {}) => ({
  id: id(n), dataset, upstreamVersion: "3.6.2+20261102121212", status: "applied", appliedAt: "2026-11-02T12:00:00.000Z", counts: { added: 212_345, retired: 3 }, diff: null, queuePath: `/admin/content-approval?importRun=${id(n)}`, ...over,
});
const runs = [
  run(1, "jmdict", { status: "breaker tripped", appliedAt: null, counts: { added: 12, changed: 1204, retired: 9041, superseded: 12, staleOverrides: 7, orphanedOverrides: 2, examplesRedrafted: 14, suspended: 3 } }),
  run(2, "yomitan", { status: "applying", appliedAt: null, counts: {} }),
  run(3, "tatoeba", { diff: { added: 212_345, changed: 8123, gone: 312 } }),
];

const open = async (page: Page, look?: (typeof LOOKS)[number]) => {
  await page.route("**/api/import/runs", (route) => route.fulfill({ json: { runs } }));
  await openIn(page, "/admin/import", look);
  await expect(page.getByRole("rowheader", { name: "JMdict" })).toBeVisible();
};

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });
    test("Import Runs fits", async ({ page }) => {
      await open(page);
      await shoot(page, `import-${viewport.width}`);
      expect(await misfits(page)).toEqual([]);
    });
  });
}

for (const look of LOOKS) {
  test(`every text on Import Runs is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    await open(page, look);
    await shoot(page, `import-${look.palette}-${look.mode}`);
    expect(await faintTexts(page)).toEqual([]);
  });
}

test("nothing on Import Runs moves under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/admin/import");
  await expect(page.getByRole("heading", { level: 1, name: "Import Runs" })).toBeVisible();
  expect(await movingParts(page)).toEqual([]);
});

test("a Learner is told that Import Runs are for the supervisor", async ({ page }) => {
  await page.goto("/admin/import");
  await expect(page.getByRole("alert")).toHaveText("Import Runs are for the supervisor.");
});
