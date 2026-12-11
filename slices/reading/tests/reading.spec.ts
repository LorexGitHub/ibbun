import { expect, test } from "@playwright/test";

// Runs as a logged-in Learner (playwright.config.ts, project `learner`). A fresh Learner has no Batch Texts yet,
// so the journey accepts the honest empty state, or reads the next Unread text when the stack has one.
test("a Learner reads their next Unread text, or is told there are none yet", async ({ page }) => {
  await page.goto("/reading");
  await expect(page.getByRole("heading", { level: 1, name: "Reading" })).toBeVisible();

  const next = page.getByRole("link", { name: "Read", exact: true });
  const empty = page.getByText(/No stories yet/);
  const earlier = page.getByRole("heading", { name: "Earlier episodes" });
  await expect(next.or(empty).or(earlier)).toBeVisible();

  if (await next.isVisible()) {
    await next.click();
    await expect(page.getByRole("button", { name: "Furigana" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Translation" })).toHaveCount(0);
    await expect(page.getByText("Read. Nothing here is graded")).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to Today" })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Words" })).toHaveCount(0);
    await page.getByRole("button", { name: "Words" }).click();
    await expect(page.getByRole("complementary", { name: "Words" })).toBeVisible();
  }
});
