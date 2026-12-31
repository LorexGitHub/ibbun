import { expect, test, type Page } from "@playwright/test";
import { faintTexts, LOOKS, misfits, movingParts, openIn, shoot, SIZES } from "../../../e2e/tests/karuta-checks.ts";

const EDRDG = "EDRDG Licence (CC BY-SA 4.0)";
const SOURCES = [
  ["JMdict", EDRDG], ["KANJIDIC2", EDRDG], ["JMnedict", EDRDG], ["KRADFILE", EDRDG], ["JmdictFurigana", EDRDG], ["Tatoeba", "CC BY 2.0 FR"],
  ["Jonathan Waller's JLPT Resources (Tanos)", "CC BY"], ["yomitan-jlpt-vocab (stephenmk)", "CC BY-SA 4.0"], ["hanabira", "CC BY 4.0"],
];

const open = async (page: Page, look?: (typeof LOOKS)[number]) => {
  await page.route("**/api/credits", async (route) => {
    const { credits } = await (await route.fetch()).json();
    await route.fulfill({ json: { credits: credits.map((credit: object, n: number) => (n < 3 ? { ...credit, version: "3.6.2+20261102121212", appliedAt: "2026-11-02T00:00:00.000Z" } : credit)) } });
  });
  await openIn(page, "/credits", look);
};

test("Credits shows every source with its licence, a link and its live version", async ({ page }) => {
  await open(page);
  for (const [name, licence] of SOURCES) {
    const row = page.getByRole("row").filter({ has: page.getByRole("link", { name, exact: true }) });
    await expect(row.getByRole("link")).toHaveAttribute("href", /^https?:/);
    await expect(row.getByRole("cell").first()).toHaveText(licence!);
    await expect(row.getByRole("cell").nth(1)).toHaveText(/ · 2026-11-02$|^\d{4}|^not imported yet$/);
  }
});

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });
    test("Credits fits", async ({ page }) => {
      await open(page);
      await shoot(page, `credits-${viewport.width}`);
      expect(await misfits(page)).toEqual([]);
    });
  });
}

for (const look of LOOKS) {
  test(`every text on Credits is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    await open(page, look);
    await shoot(page, `credits-${look.palette}-${look.mode}`);
    expect(await faintTexts(page)).toEqual([]);
  });
}

test("nothing on Credits moves under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/credits");
  await expect(page.getByRole("heading", { level: 1, name: "Credits" })).toBeVisible();
  expect(await movingParts(page)).toEqual([]);
});
