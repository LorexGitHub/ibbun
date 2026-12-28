import { expect, test, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

const LEARNER = { learnerId: "00000000-0000-7000-8000-000000000001", email: "box@ibbun.test", role: "learner" };

const stubLogin = async (page: Page) => {
  let inside = false;
  await page.route("**/api/**", (route) => route.fulfill({ status: 404, json: { message: "not in this test" } }));
  await page.route("**/api/auth/get-session", (route) => route.fulfill({ json: inside ? { user: { id: LEARNER.learnerId, email: LEARNER.email, role: LEARNER.role }, session: { token: "t" } } : null }));
  await page.route("**/api/auth/sign-in/email", (route) => {
    inside = true;
    return route.fulfill({ json: {} });
  });
};

const fastGraphics = (page: Page) =>
  page.addInitScript(() => {
    const context = WebGL2RenderingContext.prototype;
    const getExtension = context.getExtension;
    context.getExtension = function (this: WebGL2RenderingContext, name: string) {
      return name === "WEBGL_debug_renderer_info" ? null : Reflect.apply(getExtension, this, [name]);
    } as typeof getExtension;
    const getParameter = context.getParameter;
    context.getParameter = function (this: WebGL2RenderingContext, name: number) {
      return name === this.RENDERER ? "a graphics card" : Reflect.apply(getParameter, this, [name]);
    };
    context.drawElements = () => {};
    context.drawArrays = () => {};
    const nextFrame = window.requestAnimationFrame.bind(window);
    let clock = performance.now();
    window.requestAnimationFrame = (draw) => nextFrame(() => draw((clock += 16)));
  });

const noGraphics = (page: Page) =>
  page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: object) {
      return kind.startsWith("webgl") ? null : Reflect.apply(getContext, this, [kind, options]);
    } as typeof getContext;
  });

const picture = (page: Page) => page.locator(".box-login");

const logIn = async (page: Page) => {
  await page.getByLabel("Email").fill(LEARNER.email);
  await page.getByLabel("Password").fill("a long and unusual passphrase");
  await page.getByRole("button", { name: "Log in" }).click();
};

const askedFor3d = (page: Page) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (/three|\/box\/(stage|scene)/.test(request.url())) asked.push(request.url());
  });
  return asked;
};

test("the box opens over the login form, and its doors uncover Today", async ({ page }) => {
  await fastGraphics(page);
  await stubLogin(page);
  const asked = askedFor3d(page);
  await page.goto("/login");
  await expect(picture(page)).toHaveAttribute("data-picture", "live", { timeout: 20_000 });
  await expect(page.locator(".box-picture > canvas")).toHaveCount(1);
  expect(asked.length).toBeGreaterThan(0);
  expect(asked.filter((url) => new URL(url).origin !== new URL(page.url()).origin)).toEqual([]);
  await logIn(page);
  await expect(page.locator("body > .box-leaving")).toHaveCount(1);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
});

test("the front page scrolls past the live box to what is inside", async ({ page }) => {
  await fastGraphics(page);
  await stubLogin(page);
  await page.goto("/");
  await expect(picture(page)).toHaveAttribute("data-picture", "live", { timeout: 20_000 });
  await page.mouse.move(640, 120);
  await page.mouse.wheel(0, 2000);
  await expect(page.getByRole("heading", { name: "Read", exact: true })).toBeInViewport({ ratio: 1 });
});

test("a press while the box is leaving goes straight in", async ({ page }) => {
  await fastGraphics(page);
  await stubLogin(page);
  await page.goto("/login");
  await expect(picture(page)).toHaveAttribute("data-picture", "live", { timeout: 20_000 });
  await logIn(page);
  await page.locator("body > .box-leaving").waitFor({ state: "attached" });
  await page.keyboard.press("Enter");
  expect(await page.locator("canvas").count()).toBe(0);
  await expect(page).toHaveURL(/\/$/);
});

for (const [name, prepare] of [
  ["under reduced motion", (page: Page) => page.emulateMedia({ reducedMotion: "reduce" })],
  ["without WebGL", noGraphics],
] as const) {
  test(`${name} the form stands on a still picture and the 3D part is never asked for`, async ({ page }) => {
    await prepare(page);
    await stubLogin(page);
    const asked = askedFor3d(page);
    await page.goto("/login");
    await expect(picture(page)).toHaveAttribute("data-picture", "still");
    await expect(page.locator(".still-card").first()).toBeVisible();
    expect(await page.locator("canvas").count()).toBe(0);
    await logIn(page);
    await expect(page).toHaveURL(/\/$/);
    expect(asked).toEqual([]);
  });
}

test("the form works while the 3D part is still loading, and when it never arrives", async ({ page }) => {
  await fastGraphics(page);
  await stubLogin(page);
  let refuse = () => {};
  const held = new Promise<void>((done) => (refuse = done));
  await page.route(/\/box\/stage/, async (route) => {
    await held;
    await route.abort();
  });
  await page.goto("/login");
  await expect(picture(page)).toHaveAttribute("data-picture", "loading");
  await page.getByLabel("Email").fill(LEARNER.email);
  refuse();
  await expect(picture(page)).toHaveAttribute("data-picture", "still");
  await logIn(page);
  await expect(page).toHaveURL(/\/$/);
});

test("nothing moves on the account's screens under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", "/login", "/forgot-password"]) {
    await page.goto(path);
    await expect(page.locator(".karuta").getByRole("heading", { level: 1 })).toBeVisible();
    const moving = await page.evaluate(() =>
      document.getAnimations().flatMap((a) => (a.effect as KeyframeEffect).getKeyframes().flatMap((k) => ["translate", "transform", "rotate", "scale"].filter((p) => k[p] !== undefined && !/^(none|0px( 0px)?)$/.test(String(k[p]))))),
    );
    expect(moving, path).toEqual([]);
  }
});

for (const viewport of [{ width: 360, height: 560 }, { width: 390, height: 664 }, { width: 780, height: 340 }, { width: 1280, height: 800 }]) {
  test(`every card of the box fits its sheet at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/login");
    const formTop = () => page.evaluate(() => document.querySelector(".account-paper:not(.card-sheet)")!.getBoundingClientRect().top);
    await expect(page.getByLabel("Email")).toBeVisible();
    const before = await formTop();
    await page.getByRole("button", { name: "Look at the cards" }).press("Enter");
    const sheet = page.locator(".card-sheet");
    for (let card = 0; card < 32; card++) {
      await expect(sheet).toBeInViewport({ ratio: 1 });
      expect(before - (await formTop()), "the paper keeps its place").toBeLessThan(24);
      const hidden = await sheet.evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]);
      expect(hidden, (await sheet.getByRole("heading").textContent())!).toEqual([0, 0]);
      expect(await sheet.evaluate((el) => el.getBoundingClientRect().top - document.querySelector(".still-near > .grab-card")!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
      await sheet.getByRole("button", { name: "Next card" }).click();
    }
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  });
}

test("a press on a card of the still picture opens it, and Close brings the form back", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login");
  await page.locator('.still-wide .still-card[data-place="13"]').click();
  await expect(page.locator(".card-sheet")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".card-sheet")).toHaveCount(0);
  await expect(page.getByLabel("Email")).toBeVisible();
});

test("the box stays open from one door to the next", async ({ page }) => {
  await fastGraphics(page);
  await stubLogin(page);
  await page.goto("/login");
  await expect(picture(page)).toHaveAttribute("data-picture", "live", { timeout: 20_000 });
  await page.locator(".box-picture > canvas").evaluate((canvas) => canvas.setAttribute("data-first", ""));
  for (const [link, title] of [["Forgot your password?", "Reset your password"], ["Back to log in", "Log in"], ["Sign up", "Sign up"], ["Log in", "Log in"]] as const) {
    await page.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.locator(".box-picture > canvas[data-first]")).toHaveCount(1);
    await expect(picture(page)).toHaveAttribute("data-picture", "live");
  }
});

test("no other screen asks for the 3D part", async ({ page }) => {
  const asked = askedFor3d(page);
  for (const path of ["/", "/credits"]) {
    await page.goto(path, { waitUntil: "networkidle" });
  }
  expect(asked).toEqual([]);
});
