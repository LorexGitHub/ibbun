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

const PATTERNS = ["より", "ながら", "てもいいですか", "といったらありはしない", "たい", "てください", "ています", "に限ったことではない", "は", "が", "ので", "から", "まで", "だけ", "しか", "ば", "つもり", "ところ", "ように", "そうだ", "はずだ", "なければならない", "たことがある", "ほうがいい"];
const MEANINGS = ["while doing", "expresses the idea in a line about as long as they get in the data", "unconditionally, notwithstanding", "to be (polite)"];
const items = PATTERNS.map((pattern, n) => ({ id: `00000000-0000-7000-8000-0000000000${String(n).padStart(2, "0")}`, label: `〜${pattern}`, pattern, meaning: MEANINGS[n % MEANINGS.length], known: false }));

const open = async (page: Page, look = LOOKS[0]!) => {
  await page.route("**/api/placement/*", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: { level: "N5", items } })));
  await page.addInitScript((theme) => localStorage.setItem("ibbun.theme", JSON.stringify(theme)), look);
  await page.goto("/placement");
  await expect(page.locator("html")).toHaveAttribute("data-palette", look.palette);
  await expect(page.locator("html")).toHaveAttribute("data-mode", look.mode);
  await expect(page.getByRole("list", { name: "N5 cards" })).toBeVisible();
  await page.waitForTimeout(700);
};

const choose = async (page: Page) => {
  const cards = page.getByRole("list", { name: "N5 cards" }).getByRole("button");
  for (const n of [3, 0, 7, 1]) await cards.nth(n).click();
  await expect(page.getByRole("status")).toHaveText("4 chosen");
  await page.waitForTimeout(700);
};

const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
    for (const box of all(".karuta, .karuta-stage, .table-body, .mat-panel")) if (box.scrollWidth > box.clientWidth + 1) found.push(`${box.className} scrolls sideways`);
    for (const box of all(".karuta *")) {
      const bar = getComputedStyle(box).overflowY !== "visible" && box.offsetWidth - box.clientWidth > 0 && getComputedStyle(box).borderRightWidth === "0px";
      if (bar) found.push(`${box.className} shows a scrollbar`);
    }
    for (const text of all(".placement :is(h1, p, a, button, small, .grab-card), .placement-dock :is(p, .btn, .grab-card)")) {
      const deep = text.matches(".grab-card") && text.scrollHeight > text.clientHeight + 2;
      if (deep || text.scrollWidth > text.clientWidth + 2) found.push(`cut: ${text.textContent}`);
    }
    for (const target of all(".placement :is(a, button), .placement-dock .btn, .karuta-aside :is(a, button)")) {
      const { width, height } = target.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`${target.textContent} is ${Math.round(width)}x${Math.round(height)}`);
    }
    const dock = document.querySelector(".placement-dock")!;
    const parts = [...dock.children].map((part) => part.getBoundingClientRect());
    parts.slice(1).forEach((part, n) => {
      if (part.left < parts[n]!.right - 1) found.push("the panel's parts overlap");
    });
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

const SHOTS = process.env.PLACEMENT_SHOTS;
const shoot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: "jpeg", quality: 85 });
};

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test("the shelf and the panel fit", async ({ page }) => {
      await open(page);
      await shoot(page, `placement-${viewport.width}`);
      expect(await problems(page)).toEqual([]);
      await choose(page);
      await page.locator(".table-body").evaluate((body) => body.scrollTo(0, 0));
      await shoot(page, `placement-chosen-${viewport.width}`);
      expect(await problems(page)).toEqual([]);
      await expect(page.getByRole("button", { name: "Mark as Known" })).toBeInViewport({ ratio: 1 });
      await page.getByRole("button", { name: "Mark as Known" }).click();
      await expect(page.getByRole("status")).toHaveText("Placement could not save your cards.");
      expect(await problems(page)).toEqual([]);
    });
  });
}

for (const look of LOOKS) {
  test(`every text on Placement is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    await open(page, look);
    expect(await faint(page)).toEqual([]);
    await choose(page);
    await shoot(page, `placement-${look.palette}-${look.mode}`);
    expect(await faint(page)).toEqual([]);
  });
}

test("nothing moves under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      seen.push(this.className);
      return animate.apply(this, args);
    };
    for (const name of ["transitionrun", "animationstart"] as const) document.addEventListener(name, (e) => (e.target as Element).closest(".placement, .placement-dock") && seen.push(`${name} ${(e.target as Element).className}`), true);
  });
  await choose(page);
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
});
