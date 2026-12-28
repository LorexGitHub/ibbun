import { expect, test } from "@playwright/test";

const MAILPIT = process.env.MAILPIT_URL ?? "http://localhost:8025";
const PASSWORD = "a long and unusual passphrase";

const linkMailedTo = async (request: import("@playwright/test").APIRequestContext, address: string) => {
  for (let tries = 0; tries < 20; tries++) {
    const found = await (await request.get(`${MAILPIT}/api/v1/search`, { params: { query: `to:${address}` } })).json();
    const id = found.messages?.[0]?.ID;
    if (id) {
      const message = await (await request.get(`${MAILPIT}/api/v1/message/${id}`)).json();
      return /https?:\/\/\S+/.exec(message.Text)![0];
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no mail for ${address}`);
};

test.describe("a visitor", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("signs up, verifies through the mailed link, and logs in", async ({ page, request }) => {
    const email = `e2e-${Date.now()}@ibbun.test`;
    await page.goto("/signup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page.getByRole("status")).toContainText("Check your email");

    await page.goto(await linkMailedTo(request, email));
    await expect(page).toHaveURL(/\/login\?verified=1/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).not.toHaveURL(/\/login/);
  });

  test("meets the sign-up form before the box of cards first and can turn the trial down", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".box-login")).toHaveAttribute("data-picture", /live|still/);
    await expect(page.getByRole("button", { name: "Where to?" })).toHaveCount(0);
    await page.mouse.move(640, 120);
    await page.mouse.wheel(0, 2000);
    await expect(page.getByRole("heading", { name: "Read", exact: true })).toBeInViewport();
    await expect(page.getByRole("button", { name: "Sign up" })).toBeVisible();
    await page.getByRole("button", { name: "Try the whole app" }).click();
    await expect(page.getByRole("dialog")).toContainText("Nothing you do is saved");
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByRole("complementary", { name: "Trial" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Sign up" })).toBeVisible();
  });

  test("tries the whole app without one call to the server, and loses it on reload", async ({ page }) => {
    await page.goto("/signup");
    await page.getByRole("button", { name: "Try the whole app" }).click();
    await page.waitForLoadState("networkidle");
    const calls: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/")) calls.push(`${request.method()} ${request.url()}`);
    });
    await page.getByRole("button", { name: "Try without saving" }).click();
    const notice = page.getByRole("complementary", { name: "Trial" });
    await expect(notice).toContainText("Nothing is saved");

    const goTo = async (door: string) => {
      await page.keyboard.press("Control+k");
      await page.getByRole("option", { name: door }).first().click();
      await expect(notice).toBeVisible();
    };

    await goTo("Placement");
    await expect(page.getByText("〜です").first()).toBeVisible();
    await page.keyboard.press("Escape");

    await goTo("Learn");
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.getByRole("button", { name: "Turn it over" }).click();
    await expect(page.getByRole("button", { name: "Mark as Known" })).toBeVisible();
    await page.getByRole("link", { name: "Done", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(notice).toBeVisible();

    for (const [door, path] of [["Cards", "/browse"], ["Reading", "/reading"], ["Cram", "/cram"], ["Reviews", "/reviews"], ["Settings", "/settings"]] as const) {
      await goTo(door);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
    }
    await expect(page.getByRole("region", { name: "Account" })).toBeHidden();
    await page.getByLabel("Turn romaji into kana as I type").click();
    await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
    expect(calls).toEqual([]);

    await page.reload();
    await expect(page).toHaveURL(/\/login/);
    await expect(notice).toBeHidden();
  });

  test("gets the same login failure for an unknown address", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("nobody@ibbun.test");
    await page.getByLabel("Password").fill("not the password");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("alert")).toHaveText("email or password is wrong");
  });
});

test("settings shows the Learner, their session and their preferences", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByText("learner@ibbun.test")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Devices" }).getByText("(this device)")).toBeVisible();
  for (const name of ["Look", "Study", "Account"]) await expect(page.getByRole("region", { name })).toBeVisible();

  const english = page.getByLabel("Show the English translation");
  const japanese = page.getByLabel("Show the Japanese explanation");
  await expect(english).toBeVisible();
  if (await japanese.isChecked()) {
    await japanese.click();
    await expect(japanese).not.toBeChecked();
  }
  await expect(english).toBeDisabled();
  await japanese.click();
  await expect(japanese).toBeChecked();
  await expect(english).toBeEnabled();
  await page.reload();
  await expect(japanese).toBeChecked();
  await japanese.click();
  await expect(japanese).not.toBeChecked();
  await expect(english).toBeDisabled();
});

test("settings keeps how often a reading text comes, and the API takes only 3 or 5", async ({ page }) => {
  await page.goto("/settings");
  const headers = { origin: new URL(page.url()).origin };
  const put = (batchTextEvery: unknown) => page.request.put("/api/auth/preferences", { headers, data: { batchTextEvery } });
  expect((await put(3)).status()).toBe(200);
  await page.reload();
  const every3 = page.getByLabel("Every 3 batches");
  const every5 = page.getByLabel("Every 5 batches");
  await every5.click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.reload();
  await expect(every5).toBeChecked();

  for (const refused of [4, "5"]) expect((await put(refused)).status()).toBe(400);
  await page.reload();
  await expect(every5).toBeChecked();
  await every3.click();
  await expect(every3).toBeChecked();
});
