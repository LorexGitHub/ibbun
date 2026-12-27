import { expect, test, type Page } from "@playwright/test";

const SIZES = [
  { width: 360, height: 560 },
  { width: 390, height: 664 },
  { width: 430, height: 800 },
  { width: 780, height: 340 },
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
];

const PATTERNS = ["てください", "たい", "より", "ています", "ながら", "てもいいですか", "といったらありはしない", "に限ったことではない"];
const TARGET = 2;
const cards = PATTERNS.map((pattern, i) => ({ studyItemId: `00000000-0000-4000-8000-00000000000${i}`, pattern, meaning: `Expresses the idea number ${i} in a line about as long as they get in the data.` }));

const prompt = (n: number, answer: "tap" | "type") => ({
  studyItemId: cards[TARGET]!.studyItemId,
  exampleId: `example-${n}`,
  sentence: { before: "駅から遠いアパートは、駅に近いアパート", target: "より", after: "家賃がずっと安いので、学生に人気があります。" },
  answer,
  cards,
  translationEn: "Apartments far from the station are popular with students because the rent is much lower than for ones close to it.",
  japaneseExplanation: "二つのものをくらべるときに使います。",
  hint: "Compare the two apartments.",
  facets: [{ facet: "cloze", answerData: { facet: "japanese", accepted: [{ id: "a", written: "より" }], alternates: [], knownWrong: [] } }],
});

const open = async (page: Page, answer: "tap" | "type", count = 1, path = "/reviews", waitUntil: "load" | "commit" = "load") => {
  const preferences = { convertRomaji: true, explanations: "english" };
  const taken: string[] = [];
  await page.route("**/api/reviews/due", (route) => route.fulfill({ json: { preferences, reviews: Array.from({ length: count }, (_, n) => prompt(n, answer)), nextDue: null } }));
  await page.route("**/api/reviews/ghosts", (route) => route.fulfill({ json: { preferences, reviews: [] } }));
  await page.route("**/api/reviews/wrap-up/**", (route) => route.fulfill({ json: { preferences, reviews: [] } }));
  await page.route("**/api/reviews/answer", (route) => {
    const request = route.request().postDataJSON();
    if (request.taken) taken.push(request.taken);
    const passed = request.taken === cards[TARGET]!.studyItemId || request.facets[0].input === "より";
    return route.fulfill({ json: { passed, facets: [{ facet: "cloze", outcome: passed ? "pass" : "fail" }] } });
  });
  const unread = { next: { id: "text", episode: 12, title: "雨の日の駅前と小さな喫茶店", opening: "雨が降りそうだったので、たろうは駅前の小さな喫茶店に入りました。" }, more: 2 };
  await page.route("**/api/dashboard/today", (route) => route.fulfill({ json: { due: count, nextDue: null, unread, streakDays: 128, levels: [], batchSize: 10 } }));
  await page.goto(path, { waitUntil });
  await expect(page.locator(".grab, .grab-back")).toHaveCount(count && cards.length);
  await page.waitForTimeout(700);
  return taken;
};

const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const view = document.querySelector(".karuta")!;
    if (view.scrollWidth > view.clientWidth) found.push("scrolls sideways");
    const sentence = document.querySelector(".reading-ja")!;
    if (sentence.scrollWidth > sentence.clientWidth + 2 || sentence.scrollHeight > sentence.clientHeight + 2) found.push("the Sentence is cut");
    if (box(".mat-panel").bottom > innerHeight + 1) found.push("the actions are off the screen");
    if (box(".reading-card").top < box(".karuta-bar").bottom - 1 && box(".reading-card").left < box(".karuta-bar").right) found.push("the bar covers the Sentence");
    const table = box(".mat-table");
    for (const card of document.querySelectorAll(".mat-cards > :not([data-raised])")) {
      const { top, bottom, left, right } = card.getBoundingClientRect();
      if (top < table.top - 12 || bottom > table.bottom + 12 || left < 0 || right > innerWidth) found.push(`a card leaves the mat: ${card.textContent}`);
    }
    for (const target of document.querySelectorAll(".grab:enabled, .karuta-bar :is(.btn, .where-to, .who), .mat-panel :is(.btn, .input, a), .slip, .rail a")) {
      const { width, height } = target.getBoundingClientRect();
      if (width === 0) continue;
      if (width < 44 || height < 44) found.push(`${target.textContent} is ${Math.round(width)}x${Math.round(height)}`);
    }
    return found;
  });

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test("everything fits before and after a tap, a miss and typing", async ({ page }) => {
      await open(page, "tap");
      expect(await problems(page)).toEqual([]);
      await page.getByRole("button", { name: PATTERNS[0]! }).click();
      await expect(page.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
      await page.waitForTimeout(300);
      expect(await problems(page)).toEqual([]);

      await open(page, "type");
      await expect(page.getByLabel("Answer")).toBeFocused();
      expect(await problems(page)).toEqual([]);
      await page.getByLabel("Answer").fill("より");
      await page.getByRole("button", { name: "Check" }).click();
      await expect(page.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
      expect(await problems(page)).toEqual([]);
    });

    test("Today fits at rest, then becomes the session on the first card", async ({ page }) => {
      await open(page, "type", 50, "/");
      expect(await problems(page)).toEqual([]);
      await open(page, "tap", 0, "/");
      await expect(page.getByRole("navigation", { name: "Next up" }).getByRole("link", { name: /Learn 10 new/ })).toBeInViewport({ ratio: 1 });
      const taken = await open(page, "tap", 50, "/");
      await expect(page.getByRole("heading", { name: "50 cards to take" })).toBeVisible();
      expect(await problems(page)).toEqual([]);
      const rail = page.getByRole("navigation", { name: "Main" });
      await expect(rail.getByRole("link", { name: "Read, 3 waiting" })).toBeInViewport({ ratio: 1 });
      await page.getByRole("button", { name: PATTERNS[TARGET]!, exact: true }).click();
      await expect(page.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
      await expect(rail).toHaveCount(0);
      await expect(page.getByText("1 / 50")).toBeVisible();
      await page.waitForTimeout(500);
      expect(await problems(page)).toEqual([]);
      expect(taken).toEqual([cards[TARGET]!.studyItemId]);
      await page.getByRole("link", { name: "Done", exact: true }).click();
      await expect(rail).toBeVisible();
    });

    test("the Sentence fits when its font comes after it is on screen", async ({ page }) => {
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route(/fonts\.googleapis\.com.*Shippori/, async (route) => {
        await held;
        await route.continue();
      });
      await open(page, "type", 1, "/reviews", "commit");
      release();
      await page.waitForFunction(() => [...document.fonts].some((face) => face.family.includes("Shippori") && face.status === "loaded"));
      await page.waitForTimeout(300);
      expect(await problems(page)).toEqual([]);
    });

    test("every card can be tapped", async ({ page }) => {
      const taken = await open(page, "tap", cards.length);
      for (const pattern of PATTERNS) {
        await page.getByRole("button", { name: pattern, exact: true }).click();
        await page.getByRole("button", { name: "Next" }).click();
        await page.waitForTimeout(600);
      }
      expect(taken).toEqual(cards.map((card) => card.studyItemId));
      await expect(page.getByRole("heading", { name: "Session complete." })).toBeVisible();
      await expect(page.getByRole("link", { name: /Cram the Lapses/ })).toBeInViewport({ ratio: 1 });
    });
  });
}

test("the EDRDG acknowledgement and Credits can be reached on a phone", async ({ page }) => {
  await page.setViewportSize(SIZES[1]!);
  await open(page, "tap");
  await page.getByRole("link", { name: "Credits" }).scrollIntoViewIfNeeded();
  await expect(page.getByText("Electronic Dictionary Research and Development Group")).toBeInViewport();
  await expect(page.getByRole("link", { name: "Credits" })).toBeInViewport();
});
