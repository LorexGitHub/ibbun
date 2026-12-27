import { expect, test } from "@playwright/test";

test("the reviews screen shows a Review or says none are due", async ({ page }) => {
  await page.goto("/reviews");
  await expect(page.getByRole("link", { name: "Done", exact: true })).toHaveAttribute("href", "/");
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  const empty = page.getByText("No Reviews are due");
  const show = page.getByRole("button", { name: "Show answer" });
  await expect(empty.or(show)).toBeVisible();
  const check = page.getByRole("button", { name: "Check" });
  if (await check.isVisible()) {
    await check.click();
    await expect(page.getByRole("alert")).toHaveText("type an answer first");
    await expect(show).toBeVisible();
  }
});
