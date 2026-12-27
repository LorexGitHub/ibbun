import { expect, test } from "@playwright/test";

// ADR 0024, "Short windows and phones": below 640px of height or 480px of width the sea is a fixed band at the bottom.
const phone = { name: "phone portrait", width: 390, height: 844 };
const landscape = { name: "phone landscape", width: 844, height: 390 };

for (const { name, width, height } of [phone, landscape]) {
  test(`${name} ${width}x${height}: the sea is a fixed band under a sky that scrolls on its own`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/credits");
    const stage = page.locator(".app-main");
    await expect(stage).toBeVisible();

    const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
    const bandTop = height - (await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".app")!).getPropertyValue("--tide-band")) * parseFloat(getComputedStyle(document.documentElement).fontSize)));

    // The stage ends where the band starts: no content sits behind the band.
    const main = await box(".app-main");
    expect(main.y + main.height).toBeCloseTo(bandTop, 0);

    // The footer sits inside the band, and the page itself never scrolls.
    const footer = await box(".app-footer");
    expect(footer.y).toBeGreaterThanOrEqual(bandTop - 1);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);

    // The surface is drawn on the band's top edge (the left of the front wave sits within a wave's swing of it).
    await expect.poll(() => page.evaluate(() => parseFloat(document.documentElement.style.getPropertyValue("--tide-y")))).toBeGreaterThan(bandTop - 40);
    expect(await page.evaluate(() => parseFloat(document.documentElement.style.getPropertyValue("--tide-y")))).toBeLessThan(bandTop + 40);

    // The sky fades at its edges and scrolls on its own; there are no browser scrollbars.
    expect(await stage.evaluate((el) => getComputedStyle(el).overflowY)).toBe("auto");
    expect(await stage.evaluate((el) => getComputedStyle(el).maskImage)).toContain("linear-gradient");
    expect(await stage.evaluate((el) => (el as HTMLElement).offsetWidth - el.clientWidth)).toBe(0);
  });
}

test("a window that is tall and wide keeps the whole sea behind a stage that ends at the bottom", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/credits");
  const main = (await page.locator(".app-main").boundingBox())!;
  const bed = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".app")!).getPropertyValue("--tide-bed")) * parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect(main.y + main.height).toBeCloseTo(800 - bed, 0);
});
