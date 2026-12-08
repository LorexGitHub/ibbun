import { expect, test } from "@playwright/test";

// Needs the N5 fixture graph loaded (`pnpm --filter @ibbun/content-graph seed:fixture`) and a logged-in Learner.
test("a Learner ticks an N5 Grammar Point, marks it Known, and finds it Known and locked after a reload", async ({ page }) => {
  await page.goto("/placement");
  await expect(page.getByRole("heading", { name: "Placement" })).toBeVisible();
  await expect(page.getByRole("button", { name: "I know all of these" })).toBeVisible();

  const ledger = page.getByRole("list", { name: "N5 Grammar Points" });
  const first = ledger.getByRole("button").and(page.locator(":enabled")).first();
  const pattern = await first.locator(".placement-pattern").innerText();
  await first.click();
  await page.getByRole("button", { name: "Mark as Known" }).click();
  await expect(page.getByRole("status")).toHaveText("1 marked as Known.");

  await page.reload();
  const locked = page.getByRole("list", { name: "N5 Grammar Points" }).getByRole("button").filter({ hasText: pattern }).first();
  await expect(locked).toBeDisabled();
  await expect(locked).toHaveAttribute("aria-pressed", "true");
});
