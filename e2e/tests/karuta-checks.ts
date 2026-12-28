import { expect, type Page } from "@playwright/test";

export const SIZES = [
  { width: 360, height: 560 },
  { width: 390, height: 664 },
  { width: 430, height: 800 },
  { width: 780, height: 340 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
];

export const LOOKS = ["tatami", "indigo", "felt", "snow"].flatMap((palette) => ["light", "dark"].map((mode) => ({ palette, mode })));

const SHOTS = process.env.KARUTA_SHOTS;

export const openIn = async (page: Page, path: string, look = LOOKS[0]!) => {
  await page.addInitScript((theme) => localStorage.setItem("ibbun.theme", JSON.stringify(theme)), look);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-palette", look.palette);
  await expect(page.locator("html")).toHaveAttribute("data-mode", look.mode);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(700);
};

export const shoot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: "jpeg", quality: 85 });
  const more = await page.locator(".table-body").evaluate((body) => body.scrollHeight - body.clientHeight);
  if (more < 1) return;
  await page.locator(".table-body").evaluate((body) => body.scrollTo(0, body.scrollHeight));
  await page.screenshot({ path: `${SHOTS}/${name}-end.jpg`, type: "jpeg", quality: 85 });
};

export const misfits = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const body = document.querySelector(".table-body")!;
    for (const box of document.querySelectorAll(".karuta, .karuta-stage, .table-body, .table-body *:not(select, input)")) {
      const { display, position } = getComputedStyle(box);
      if (display !== "inline" && position !== "absolute" && box.clientWidth > 1 && box.scrollWidth > box.clientWidth + 1) found.push(`${box.tagName} ${box.textContent!.slice(0, 40)} is cut or scrolls sideways`);
    }
    for (const box of document.querySelectorAll(".karuta-stage, .table-body")) if (box instanceof HTMLElement && box.offsetWidth - box.clientWidth > 0) found.push(`${box.className} shows a scrollbar`);
    const edge = body.getBoundingClientRect();
    for (const el of body.querySelectorAll("*")) {
      const { left, right, width } = el.getBoundingClientRect();
      if (width > 1 && (left < edge.left - 1 || right > edge.right + 1)) found.push(`${el.tagName} ${el.textContent!.slice(0, 40)} leaves the screen`);
    }
    const bar = document.querySelector(".karuta-bar")!.getBoundingClientRect();
    if (edge.top < bar.bottom - 1 && edge.left < bar.right) found.push("the bar covers the screen");
    for (const target of document.querySelectorAll(".table-body :is(a, button, input, select), .karuta-bar :is(a, button), .rail a")) {
      const { width, height } = target.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`${target.textContent || target.tagName} is ${Math.round(width)}x${Math.round(height)}`);
    }
    return found;
  });

export const faintTexts = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgb = (color: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const light = ([r, g, b]: number[]) => {
      const [x, y, z] = [r!, g!, b!].map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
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
      if (ratio < 4.5) found.push(`${el.textContent!.slice(0, 30)}: ${ratio.toFixed(2)}`);
    }
    return found;
  });

export const movingParts = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().flatMap(({ effect }) => {
      if (!(effect instanceof KeyframeEffect) || Number(effect.getComputedTiming().activeDuration) < 1) return [];
      const moves = effect.getKeyframes().some((frame) => ["translate", "transform", "scale", "rotate"].some((name) => name in frame));
      return moves ? [`${effect.target?.tagName} ${effect.target?.className}`] : [];
    }),
  );
