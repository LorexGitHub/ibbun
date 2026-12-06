import { expect, test } from "@playwright/test";

// Runs in the `learner` project, so the Learner is already logged in (playwright.config.ts).
// Needs the N5 fixture graph loaded (`pnpm --filter @ibbun/content-graph seed:fixture`).
test("a Learner browses the Grammar Points of a level, searches them, and opens one with Learn now", async ({ page }) => {
  await page.goto("/browse");
  await expect(page.getByRole("heading", { level: 1, name: "Library" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "N5" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Kanji" })).toHaveCount(0);
  await expect(page.getByRole("list", { name: "N5 Grammar Points" })).toBeVisible();

  await page.getByRole("searchbox", { name: "Search" }).fill("topic marker");
  await expect(page.getByRole("list", { name: "Search results" })).toBeVisible();
  await page.getByRole("link", { name: /^〜は/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: "〜は" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Learn now" })).toHaveAttribute("href", /^\/learn\?now=/);
  await expect(page.getByRole("link", { name: "Cram this" })).toHaveAttribute("href", /^\/cram\?items=/);
  await expect(page.getByRole("article").getByText("N5", { exact: true })).toBeVisible();
});
