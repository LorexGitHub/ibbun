import { expect, test, type Page } from "@playwright/test";

const SIZES = [
  { width: 360, height: 560 },
  { width: 390, height: 664 },
  { width: 430, height: 800 },
  { width: 780, height: 340 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
];
const LOOKS = ["tatami", "indigo", "felt", "snow"].flatMap((palette) => ["light", "dark"].map((mode) => ({ palette, mode })));
const VISITOR = { cookies: [], origins: [] };
const VISITED = ["/", "/signup", "/login?reset=1", "/forgot-password", "/reset-password?token=t", "/reset-password"];

const SHOTS = process.env.ACCOUNT_SHOTS;
const shoot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: "jpeg", quality: 85 });
};
const nameOf = (path: string) => (path === "/" ? "welcome" : path.replace(/\W+/g, "-").slice(1));

const open = async (page: Page, path: string, look = { palette: "tatami", mode: "light" }) => {
  await page.addInitScript((theme) => localStorage.setItem("ibbun.theme", JSON.stringify(theme)), look);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-palette", look.palette);
  await expect(page.locator("html")).toHaveAttribute("data-mode", look.mode);
  await expect(page.locator(".karuta").getByRole("heading", { level: 1 })).toBeVisible();
  if (path === "/account") await expect(page.getByText("(this device)")).toBeVisible();
  await page.waitForTimeout(700);
};

const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const wide = document.documentElement.clientWidth;
    for (const box of document.querySelectorAll("html, .karuta-stage, .karuta-main, .table-body")) {
      if (box.scrollWidth > box.clientWidth + 1) found.push(`${box.className || box.tagName} scrolls sideways`);
      if (box instanceof HTMLElement && box.tagName !== "HTML" && box.offsetWidth !== box.clientWidth) found.push(`${box.className} shows a scrollbar`);
    }
    for (const text of document.querySelectorAll(".karuta :is(h1, h2, h3, p, label, .btn, a, li)")) {
      if (text.closest(".still")) continue;
      const { left, right } = text.getBoundingClientRect();
      if (text.scrollWidth > text.clientWidth + 2 && getComputedStyle(text).display !== "inline") found.push(`cut across: ${text.textContent}`);
      if (left < -1 || right > wide + 1) found.push(`off the screen: ${text.textContent}`);
    }
    for (const line of document.querySelectorAll(".reading-ja")) if (line.scrollHeight > line.clientHeight + 2) found.push(`cut down: ${line.textContent}`);
    for (const target of document.querySelectorAll(".karuta :is(button, a, .segments label, .switch, .input)")) {
      if (target.closest(".dictionary-credit") || target.getClientRects().length === 0) continue;
      const { width, height } = target.getBoundingClientRect();
      if (width < 43.9 || height < 43.9) found.push(`${target.textContent || target.className} is ${Math.round(width)}x${Math.round(height)}`);
    }
    return found;
  });

const faint = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const paint = (colors: string[]) => {
      canvas.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
      }
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const light = ([r, g, b]: number[]) => {
      const [x, y, z] = [r!, g!, b!].map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
    };
    const under = (el: Element | null): string[] => {
      if (!el) return ["white"];
      const color = getComputedStyle(el).backgroundColor;
      return paint([color])[3]! > 250 ? [color] : [...under(el.parentElement), color];
    };
    const found: string[] = [];
    for (const el of document.querySelectorAll(".karuta *")) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own || el.closest(".still, .swatch") || el.getClientRects().length === 0) continue;
      const behind = under(el);
      const [a, b] = [light(paint([...behind, getComputedStyle(el).color])), light(paint(behind))].sort((x, y) => y - x);
      const ratio = (a! + 0.05) / (b! + 0.05);
      if (ratio < 4.5) found.push(`${el.textContent!.slice(0, 30)}: ${ratio.toFixed(2)}`);
    }
    return found;
  });

const everySize = (paths: string[]) => {
  for (const viewport of SIZES) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
      test.use({ viewport });
      for (const path of paths) {
        test(`${path} fits`, async ({ page }) => {
          await open(page, path);
          await shoot(page, `${nameOf(path)}-${viewport.width}`);
          expect(await problems(page)).toEqual([]);
        });
      }
    });
  }
};

const everyLook = (paths: string[]) => {
  for (const look of LOOKS) {
    test(`every text of ${paths.join(", ")} is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
      for (const path of paths) {
        await open(page, path, look);
        await shoot(page, `${nameOf(path)}-${look.palette}-${look.mode}`);
        expect(await faint(page), path).toEqual([]);
      }
    });
  }
};

test.describe("a visitor", () => {
  test.use({ storageState: VISITOR });
  everySize(VISITED);
  everyLook(VISITED);

  for (const look of LOOKS) {
    test(`a refused login is readable and leaves the form usable in ${look.palette} ${look.mode}`, async ({ page }) => {
      await page.route("**/api/auth/sign-in/email", (route) => route.fulfill({ status: 401, json: { message: "email or password is wrong" } }));
      await open(page, "/login", look);
      await page.getByLabel("Email").fill("nobody@ibbun.test");
      await page.getByLabel("Password").fill("not the password");
      await page.getByRole("button", { name: "Log in" }).click();
      await expect(page.getByRole("alert")).toHaveText("email or password is wrong");
      await page.waitForTimeout(300);
      expect(await faint(page)).toEqual([]);
      await expect(page.getByLabel("Password")).toBeEditable();
      await expect(page.getByRole("button", { name: "Log in" })).toBeEnabled();
    });
  }
});

test.describe("a Learner", () => {
  everySize(["/settings", "/account"]);
  everyLook(["/settings", "/account"]);
});
