import { expect, test } from "@playwright/test";

test("a Learner chooses an N5 card, marks it Known, and finds it in the box and off the shelf", async ({ page }) => {
  await page.goto("/placement");
  await expect(page.getByRole("heading", { name: "Placement" })).toBeVisible();
  const first = page.getByRole("list", { name: "N5 cards" }).getByRole("button").first();
  const label = (await first.locator(":scope > [lang=ja]").textContent())!;
  const starts = new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} `);
  await first.click();
  await expect(page.getByRole("status")).toHaveText("1 chosen");
  await page.getByRole("button", { name: "Mark as Known" }).click();

  await expect(page).toHaveURL(/\/browse\?level=n5$/);
  await expect(page.getByRole("list", { name: "Young" }).getByRole("link", { name: starts })).toBeVisible();

  await page.getByRole("link", { name: "Placement" }).click();
  await expect(page.getByRole("button", { name: "I know all of these" })).toBeVisible();
  await expect(page.getByRole("list", { name: "N5 cards" }).getByText(label, { exact: true })).toHaveCount(0);
});
