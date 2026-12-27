import { expect, test } from "@playwright/test";

test("a Learner reads their next Unread text, or is told there are none yet", async ({ page }) => {
  await page.goto("/reading");
  await expect(page.getByRole("heading", { level: 1, name: "Stories written from your cards" })).toBeVisible();

  const next = page.getByRole("link", { name: /Unread$/ });
  const empty = page.getByText(/No stories yet/);
  const again = page.getByRole("heading", { name: "Read them again" });
  await expect(next.or(empty).or(again).first()).toBeVisible();

  if (await next.isVisible()) {
    await next.click();
    for (const name of ["Furigana", "Set upright"]) await expect(page.getByRole("switch", { name })).toBeChecked();
    await expect(page.getByRole("button", { name: "Done", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "All stories" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Words" })).toHaveCount(0);
    await page.getByRole("button", { name: "Words in this text" }).click();
    await expect(page.getByRole("region", { name: "Words" })).toBeVisible();
  }
});
