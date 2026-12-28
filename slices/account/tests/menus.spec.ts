import { expect, test, type Page } from "@playwright/test";

const LOOKS = ["tatami", "indigo", "felt", "snow"].flatMap((palette) => ["light", "dark"].map((mode) => ({ palette, mode })));

const faint = (page: Page, within: string) =>
  page.evaluate((within) => {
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
    return [...document.querySelectorAll(`${within}, ${within} *`)]
      .filter((el) => el.checkVisibility() && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
      .map((el) => {
        const [a, b] = [light(rgb(getComputedStyle(el).color)), light(under(el))].sort((x, y) => y - x);
        return { text: el.textContent!.slice(0, 30), ratio: (a! + 0.05) / (b! + 0.05) };
      })
      .filter(({ ratio }) => ratio < 4.5)
      .map(({ text, ratio }) => `${text}: ${ratio.toFixed(2)}`);
  }, within);

for (const look of LOOKS) {
  test(`the menus and the empty Practice Texts are readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    await page.addInitScript((theme) => localStorage.setItem("ibbun.theme", JSON.stringify(theme)), look);
    await page.route("**/api/reading/practice/texts", (route) => route.fulfill({ json: { texts: [] } }));
    await page.goto("/reading/practice");
    await expect(page.getByText("Nothing here yet")).toBeVisible();
    await page.waitForTimeout(700);
    expect(await faint(page, ".practice-library")).toEqual([]);
    await page.getByRole("button", { name: /^Account/ }).click();
    await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
    await page.waitForTimeout(400);
    expect(await faint(page, ".menu")).toEqual([]);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Where to?" })).toBeVisible();
    await page.waitForTimeout(400);
    expect(await faint(page, ".cmd")).toEqual([]);
  });
}

for (const viewport of [{ width: 360, height: 560 }, { width: 780, height: 340 }, { width: 1280, height: 800 }]) {
  test(`the menu of places fits at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/browse");
    await expect(page.getByRole("heading", { level: 1, name: "Your cards" })).toBeVisible();
    await page.keyboard.press("Control+k");
    const menu = page.getByRole("dialog", { name: "Where to?" });
    await expect(menu).toBeInViewport({ ratio: 1 });
    expect((await menu.getByRole("combobox").locator("..").boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
}
