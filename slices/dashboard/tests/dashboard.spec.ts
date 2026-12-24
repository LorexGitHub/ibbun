import { expect, test } from "@playwright/test";

test("a Learner lands on Today, where the first Review and what is next wait", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^(Today|\d+ cards? to take)$/);
  const places = page.getByRole("navigation", { name: "Main" }).getByRole("link");
  await expect(places).toHaveText([/Today/, /Learn/, /Read/, /Cards/]);
  await expect(page.getByRole("button", { name: "Show answer" }).or(page.getByRole("heading", { name: "No Reviews are due." }))).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Next up" }).getByRole("link", { name: /Learn \d+ new/ })).toHaveAttribute("href", "/learn");
});

test("a Learner opens a JLPT Level's page and finds its progress and its doors", async ({ page }) => {
  await page.goto("/level/n5");

  await expect(page.getByRole("heading", { level: 1, name: "N5" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Progress" }).getByRole("listitem")).toHaveText([/^Grammar/, /^Texts/]);
  const doors = page.getByRole("navigation", { name: "Doors at N5" });
  await expect(doors.getByRole("link")).toHaveText([/Reviews/, /Learn/, /Reading/, /Placement/]);
  await expect(doors.getByRole("link", { name: /Reviews/ })).toHaveAttribute("href", "/reviews?level=n5");
});
