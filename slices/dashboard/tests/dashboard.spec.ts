import { expect, test } from "@playwright/test";

test("a Learner lands on Today, where the first Review and what is next wait", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^(Today|\d+ cards? to take)$/);
  const places = page.getByRole("navigation", { name: "Main" }).getByRole("link");
  await expect(places).toHaveText([/Today/, /Learn/, /Read/, /Cards/]);
  await expect(page.getByRole("button", { name: "Show answer" }).or(page.getByRole("heading", { name: "No Reviews are due." }))).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Next up" }).getByRole("link", { name: /Learn \d+ new/ })).toHaveAttribute("href", "/learn");
});

test("a Learner goes from Cards to the way up, and from a level to Placement for it", async ({ page }) => {
  await page.goto("/browse");
  await page.getByRole("link", { name: "Your way up" }).click();

  await expect(page).toHaveURL(/\/level\/n5$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your way up" })).toBeVisible();
  const boxes = page.getByRole("list", { name: "JLPT Levels" }).getByRole("listitem");
  await expect(boxes.getByRole("heading")).toHaveText(["N5", "N4", "N3", "N2", "N1"]);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Cards" })).toHaveAttribute("aria-current", "page");
  await boxes.first().getByRole("link", { name: "Placement N5" }).click();
  await expect(page).toHaveURL(/\/placement\?level=n5$/);
  await expect(page.getByRole("button", { name: "N5", exact: true })).toHaveAttribute("aria-pressed", "true");
});
