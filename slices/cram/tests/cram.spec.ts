import { expect, test } from "@playwright/test";

test("choose cards, practise them and leave the schedule as it was", async ({ page }) => {
  const mastery = async () => (await page.request.get("/api/cram/items?level=N5")).json();
  await page.goto("/browse");
  await page.getByRole("link", { name: "Cram", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cram" })).toBeVisible();
  const before = await mastery();
  await page.getByRole("button", { name: "Choose all" }).click();
  await expect(page.getByText(/^\d+ chosen$/)).toBeVisible();
  await page.getByRole("button", { name: "Practise" }).click();

  const left = page.locator(".cram-count b");
  await expect(left).toHaveText(`${before.length}`);
  await page.getByRole("group", { name: "Cards on the mat" }).getByRole("button").first().click();
  await expect(page.getByRole("status")).toContainText(/Right\.|It was/);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(left).toHaveText(`${before.length - 1}`);
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByRole("status")).toContainText("It was");
  expect(await mastery()).toEqual(before);
  await page.getByRole("link", { name: "Done", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});
