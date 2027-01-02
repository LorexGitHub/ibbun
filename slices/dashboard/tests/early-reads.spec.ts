import { expect, test } from "@playwright/test";

const PLACES = [
  { name: /Learn/, reads: ["/api/learn/batch", "/api/learn/state"] },
  { name: /Read/, reads: ["/api/reading/episodes"] },
  { name: /Cards/, reads: ["/api/browse/levels/N5"] },
  { name: /Today/, reads: ["/api/dashboard/today", "/api/reviews/due"] },
];

declare global {
  interface Window {
    begun: { path: string; shut: boolean }[];
  }
}

test("each place on the rail starts its opening reads while the doors shut, and reads each once", async ({ page }) => {
  await page.addInitScript(() => {
    window.begun = [];
    const send = window.fetch;
    window.fetch = (input, init) => {
      const { pathname } = new URL(input instanceof Request ? input.url : input, location.origin);
      const shut = document.querySelector(".doors")?.hasAttribute("data-shut") ?? false;
      if (pathname.startsWith("/api/") && !pathname.startsWith("/api/auth/")) window.begun.push({ path: pathname, shut });
      return send(input, init);
    };
  });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Next up" })).toBeVisible({ timeout: 20_000 });

  for (const { name, reads } of PLACES) {
    await page.evaluate(() => void (window.begun = []));
    const place = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });
    await place.click();
    await expect(place).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".loading")).toHaveCount(0);
    await page.waitForLoadState("networkidle");
    const begun = await page.evaluate(() => window.begun);
    const opening = begun.filter(({ path }) => reads.includes(path));
    expect(opening.sort((a, b) => a.path.localeCompare(b.path))).toEqual(reads.map((path) => ({ path, shut: true })));
  }
});
