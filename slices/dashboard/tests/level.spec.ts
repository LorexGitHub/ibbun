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

const step = (level: string, total: number, known: number, textsRead: number, started = true) => ({ level, total, known, textsRead, started });
const levels = [step("N5", 121, 121, 128), step("N4", 176, 62, 12), step("N3", 220, 0, 1), step("N2", 214, 0, 0, false), step("N1", 0, 0, 0, false)];

const open = async (page: Page, slug: string, look = LOOKS[0]!) => {
  await page.route("**/api/dashboard/levels", (route) => route.fulfill({ json: { levels } }));
  await page.addInitScript((theme) => localStorage.setItem("ibbun.theme", JSON.stringify(theme)), look);
  await page.goto(`/level/${slug}`);
  await expect(page.locator("html")).toHaveAttribute("data-palette", look.palette);
  await expect(page.locator("html")).toHaveAttribute("data-mode", look.mode);
  await expect(page.getByRole("list", { name: "JLPT Levels" })).toBeVisible();
  await page.waitForTimeout(800);
};

const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
    for (const box of all(".karuta, .karuta-stage, .table-body")) if (box.scrollWidth > box.clientWidth + 1) found.push(`${box.className} scrolls sideways`);
    for (const box of all(".karuta *")) {
      const bar = getComputedStyle(box).overflowY !== "visible" && box.offsetWidth - box.clientWidth > 0 && getComputedStyle(box).borderRightWidth === "0px";
      if (bar) found.push(`${box.className} shows a scrollbar`);
    }
    for (const text of all(".way-up :is(h1, h2, p, a, .grab-card)")) {
      const deep = text.matches(".grab-card") && text.scrollHeight > text.clientHeight + 2;
      if (deep || text.scrollWidth > text.clientWidth + 2) found.push(`cut: ${text.textContent}`);
    }
    for (const target of all(".way-up a, .karuta-aside :is(a, button)")) {
      const { width, height } = target.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`${target.textContent} is ${Math.round(width)}x${Math.round(height)}`);
    }
    const bar = document.querySelector(".karuta-bar")!.getBoundingClientRect();
    if (document.querySelector(".table-body")!.getBoundingClientRect().top < bar.bottom - 1) found.push("the bar covers the screen");
    return found;
  });

const faint = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgb = (color: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const light = (color: number[]) => {
      const [x, y, z] = color.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
    };
    const under = (el: Element | null): number[] => {
      if (!el) return [255, 255, 255, 255];
      const color = rgb(getComputedStyle(el).backgroundColor);
      return color[3]! > 250 ? color : under(el.parentElement);
    };
    const found: string[] = [];
    for (const el of document.querySelectorAll(".table-screen *, .karuta-aside *, .app-footer *")) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      const [a, b] = [light(rgb(getComputedStyle(el).color)), light(under(el))].sort((x, y) => y - x);
      const ratio = (a! + 0.05) / (b! + 0.05);
      const clear = getComputedStyle(el).opacity === "1";
      if (ratio < 4.5 || (!clear && el.closest(".table-screen"))) found.push(`${el.textContent!.slice(0, 30)}: ${ratio.toFixed(2)}${clear ? "" : ", see-through"}`);
    }
    return found;
  });

const SHOTS = process.env.LEVEL_SHOTS;
const shoot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: "jpeg", quality: 85 });
};

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test("the way up fits, and opens on the level in the address", async ({ page }) => {
      await open(page, "n5");
      await shoot(page, `way-${viewport.width}`);
      expect(await problems(page)).toEqual([]);
      await open(page, "n1");
      await expect(page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "N1" }) })).toBeInViewport({ ratio: 0.99 });
      expect(await problems(page)).toEqual([]);
    });
  });
}

for (const look of LOOKS) {
  test(`every text on the way up is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    await open(page, "n5", look);
    await shoot(page, `way-${look.palette}-${look.mode}`);
    expect(await faint(page)).toEqual([]);
  });
}

test("nothing moves under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    for (const name of ["transitionrun", "animationstart"] as const) document.addEventListener(name, (e) => (e.target as Element).closest(".way-up > header, .ways") && seen.push((e.target as Element).className), true);
  });
  await open(page, "n4");
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
});

test.describe("a rail that arrives after the levels", () => {
  test.use({ viewport: SIZES[0]! });

  test("the level in the address stays in view, until the Learner scrolls", async ({ page }) => {
    await page.route("**/api/auth/get-session", async (route) => {
      await new Promise((done) => setTimeout(done, 1500));
      await route.continue();
    });
    await open(page, "n1");
    await expect(page.getByRole("link", { name: "Today" })).toBeVisible();
    const box = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "N1" }) });
    await expect(box).toBeInViewport({ ratio: 0.99 });
    await page.mouse.move(180, 300);
    await page.mouse.wheel(0, -2000);
    await expect(page.getByRole("heading", { name: "Your way up" })).toBeInViewport();
    await page.waitForTimeout(500);
    await expect(box).not.toBeInViewport();
  });
});
