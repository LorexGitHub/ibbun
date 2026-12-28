import { expect, test } from "@playwright/test";
import { Batch } from "../contract.ts";
import { parsed } from "../server/parsed.ts";

test("the learn screen shows where it draws from and the next Study Items, or says nothing is left", async ({ page }) => {
  await page.goto("/learn");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: /new cards?/ })).toBeVisible();
  await expect(main.getByRole("radio", { name: "N5" })).toBeChecked();
  await expect(main.getByRole("checkbox")).toHaveCount(0);
  await expect(main.getByText(/today|tomorrow/i)).toHaveCount(0);

  const start = main.getByRole("button", { name: "Start", exact: true });
  const none = main.getByText(/Nothing new is left/);
  await expect(start.or(none)).toBeVisible();
  if (await start.isVisible()) {
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await start.click();
    await expect(page.getByRole("heading", { name: /^New card 1 of \d+$/ })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
    await main.getByRole("button", { name: "Turn it over" }).click();
    await expect(main.getByRole("button", { name: "Mark as Known" })).toBeVisible();
  }
});

test("Learn now opens the lessons of the asked-for item without the start page", async ({ page }) => {
  await page.goto("/learn");
  const main = page.getByRole("main");
  await expect(main.getByRole("button", { name: "Start", exact: true }).or(main.getByText(/Nothing new is left/))).toBeVisible();
  const body = await page.evaluate(async () => (await fetch("/api/learn/batch")).json());
  const id = parsed(Batch, body).items[0]?.lesson.studyItemId;
  test.skip(!id, "no item left to learn now in this Learner's Active Levels");
  await page.goto(`/learn?now=${id}`);
  await expect(page.getByRole("heading", { name: /^New card 1 of \d+$/ })).toBeVisible();
  await expect(main.getByRole("radio", { name: "N5" })).toBeHidden();
});
