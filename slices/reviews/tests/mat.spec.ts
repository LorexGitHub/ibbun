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

const wear = (page: Page, look: { palette: string; mode: string }) => page.addInitScript((theme) => localStorage.setItem("ibbun.theme", JSON.stringify(theme)), look);

const SHOTS = process.env.REVIEWS_SHOTS;
const shoot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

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
  await expect(page.locator(".laid-card")).toHaveCount(count && cards.length);
  await page.waitForTimeout(900);
  return taken;
};

test("the way out stands at the right edge when nothing is due", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, "tap", 0);
  const done = (await page.locator(".karuta-aside").boundingBox())!;
  expect(done.x + done.width).toBeGreaterThan(1200);
});

const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
    for (const part of document.querySelectorAll(".karuta, .karuta-stage")) if (part.scrollWidth > part.clientWidth + 1) found.push(`${part.className} scrolls sideways`);
    for (const part of document.querySelectorAll(".karuta *")) if (part instanceof HTMLElement && part.offsetWidth - part.clientWidth > 4 && getComputedStyle(part).scrollbarWidth !== "none" && /auto|scroll/.test(getComputedStyle(part).overflow) && part.scrollHeight > part.clientHeight) found.push(`${part.className} shows a scrollbar`);
    for (const text of document.querySelectorAll(".reading-ja, .reading-en, .grab-card, .slip, .review-panel")) {
      if (text.scrollWidth > text.clientWidth + 2 || text.scrollHeight > text.clientHeight + 2) found.push(`cut: ${text.className} ${text.textContent}`);
    }
    const field = document.querySelector<HTMLInputElement>(".review-typed .input");
    if (field) {
      const pen = document.createElement("canvas").getContext("2d")!;
      const { fontWeight, fontSize, fontFamily } = getComputedStyle(field, "::placeholder");
      pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
      if (pen.measureText(field.placeholder).width > field.clientWidth - 28) found.push("cut: the placeholder");
    }
    const parts = [".review-title > *", ".karuta-aside", ".review-sentence", ".laid", ".review-panel", ".review-over > *"].flatMap((selector) => [...document.querySelectorAll(selector)].filter((el) => getComputedStyle(el).visibility === "visible").map((el) => ({ selector, at: el.getBoundingClientRect() })));
    for (const [i, one] of parts.entries()) {
      if (one.at.bottom > innerHeight + 1) found.push(`${one.selector} is off the screen`);
      for (const two of parts.slice(i + 1)) {
        const across = Math.min(one.at.right, two.at.right) - Math.max(one.at.left, two.at.left);
        const down = Math.min(one.at.bottom, two.at.bottom) - Math.max(one.at.top, two.at.top);
        if (one.selector !== two.selector && across > 1 && down > 1) found.push(`${one.selector} is under ${two.selector}`);
      }
    }
    const table = box(".laid");
    for (const card of document.querySelectorAll(".laid-place:not([data-raised])")) {
      const { top, bottom, left, right } = card.getBoundingClientRect();
      if (top < table!.top - 1 || bottom > table!.bottom + 1 || left < 0 || right > innerWidth) found.push(`a card leaves the mat: ${card.textContent}`);
    }
    for (const card of document.querySelectorAll(".review-fan li")) {
      const { left, right } = card.getBoundingClientRect();
      if (left < 0 || right > innerWidth) found.push(`a card leaves the fan: ${card.textContent}`);
    }
    for (const target of document.querySelectorAll(".laid-place:enabled, .karuta-bar :is(.btn, .where-to, .who), .review-panel :is(.btn, .input), .review-over a, .slip, .rail a")) {
      const { width, height } = target.getBoundingClientRect();
      if (width === 0) continue;
      if (width < 44 || height < 44) found.push(`${target.textContent} is ${Math.round(width)}x${Math.round(height)}`);
    }
    return found;
  });

const faint = (page: Page) =>
  page.evaluate(() => {
    const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgb = (color: string) => {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = color;
      pen.fillRect(0, 0, 1, 1);
      return [...pen.getImageData(0, 0, 1, 1).data];
    };
    const light = (color: number[]) => {
      const [x, y, z] = color.slice(0, 3).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
    };
    const under = (el: Element | null): number[] => {
      if (!el) return [255, 255, 255, 255];
      const color = rgb(getComputedStyle(el).backgroundColor);
      return color[3]! > 250 ? color : under(el.parentElement);
    };
    const ratio = (ink: string, el: Element) => {
      const [a, b] = [light(rgb(ink)), light(under(el))].sort((x, y) => y - x);
      return (a! + 0.05) / (b! + 0.05);
    };
    const found: string[] = [];
    for (const el of document.querySelectorAll(".karuta-bar *, .mat-screen *, .rail *")) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own || !el.checkVisibility() || el.closest("[data-down] .laid-front")) continue;
      const at = ratio(getComputedStyle(el).color, el);
      if (at < 4.5) found.push(`${el.textContent}: ${at.toFixed(2)}`);
    }
    const field = document.querySelector(".review-typed .input");
    const hint = field && ratio(getComputedStyle(field, "::placeholder").color, field);
    if (hint && hint < 4.5) found.push(`the placeholder: ${hint.toFixed(2)}`);
    return found;
  });

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test("everything fits before and after a tap, a miss and typing", async ({ page }) => {
      await open(page, "tap");
      await shoot(page, `tap-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
      await page.getByRole("button", { name: PATTERNS[7]! }).click();
      await expect(page.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
      await page.waitForTimeout(800);
      await shoot(page, `miss-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);

      await open(page, "type");
      await expect(page.getByLabel("Answer")).toBeFocused();
      await shoot(page, `type-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
      await page.getByLabel("Answer").fill("より");
      await page.getByRole("button", { name: "Check" }).click();
      await expect(page.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
      await expect(page.locator(".filled")).toHaveText("より");
      await page.waitForTimeout(300);
      await shoot(page, `right-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
    });

    test("Today fits at rest, then becomes the session on the first card", async ({ page }) => {
      await open(page, "type", 50, "/");
      await shoot(page, `today-type-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
      await open(page, "tap", 0, "/");
      await expect(page.getByRole("navigation", { name: "Next up" }).getByRole("link", { name: "Learn 10 new cards" })).toBeInViewport({ ratio: 1 });
      await shoot(page, `empty-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
      const taken = await open(page, "tap", 50, "/");
      await expect(page.getByRole("heading", { name: "50 due" })).toBeVisible();
      for (const name of [/雨の日の駅前/, "Learn 10 new cards"]) await expect(page.getByRole("navigation", { name: "Next up" }).getByRole("link", { name })).toBeInViewport({ ratio: 1 });
      await shoot(page, `today-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
      const rail = page.getByRole("navigation", { name: "Main" });
      await expect(rail.getByRole("link", { name: "Read, 3 waiting" })).toBeInViewport({ ratio: 1 });
      await page.getByRole("button", { name: PATTERNS[TARGET]!, exact: true }).click();
      await expect(page.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
      await expect(rail).toHaveCount(0);
      await expect(page.locator(".review-count", { hasText: "50 due" })).toBeVisible();
      await page.waitForTimeout(1200);
      expect.soft(await problems(page)).toEqual([]);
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
      expect.soft(await problems(page)).toEqual([]);
    });

    test("every card can be tapped", async ({ page }) => {
      test.setTimeout(90_000);
      const taken = await open(page, "tap", cards.length);
      for (const pattern of PATTERNS) {
        await page.getByRole("button", { name: pattern, exact: true }).click();
        await page.getByRole("button", { name: "Next" }).click();
        await page.waitForTimeout(900);
      }
      expect(taken).toEqual(cards.map((card) => card.studyItemId));
      await expect(page.getByRole("heading", { name: "Reviews done" })).toBeVisible();
      await page.waitForTimeout(1500);
      await shoot(page, `done-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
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

for (const look of LOOKS) {
  test(`every text is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    await wear(page, look);
    const check = async (name: string) => {
      await shoot(page, `${name}-${look.palette}-${look.mode}`);
      expect(await faint(page), name).toEqual([]);
    };
    await open(page, "tap", 3, "/");
    await check("today");
    await page.getByRole("button", { name: PATTERNS[0]!, exact: true }).click();
    await page.waitForTimeout(900);
    await check("miss");
    await open(page, "type", 1);
    await check("type");
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await check("alert");
    await page.getByLabel("Answer").fill("より");
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.locator(".filled")).toHaveText("より");
    await page.waitForTimeout(400);
    await check("right");
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("heading", { name: "Reviews done" })).toBeVisible();
    await page.waitForTimeout(1000);
    await check("done");
    await open(page, "tap", 0, "/");
    await check("empty");
  });
}

test("a right card flies from the mat into the gap", async ({ page }) => {
  await open(page, "tap", 2);
  await page.getByRole("button", { name: PATTERNS[TARGET]!, exact: true }).click();
  const away = await page.evaluate(async () => {
    const middle = (el: Element) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      return [left + width / 2, top + height / 2] as const;
    };
    const seen: number[] = [];
    while (!document.querySelector(".filled")) {
      const [card, gap] = [document.querySelector("[data-asked]"), document.querySelector(".gap")];
      if (card && gap) seen.push(Math.hypot(middle(card)[0] - middle(gap)[0], middle(card)[1] - middle(gap)[1]));
      await new Promise(requestAnimationFrame);
    }
    return seen;
  });
  expect(away.length).toBeGreaterThan(5);
  expect(away.at(-1)!).toBeLessThan(away[0]! / 4);
});

test("nothing moves under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const moving = () => page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getComputedTiming().duration !== 0 && a.playState === "running" && (a.effect as KeyframeEffect).target?.closest(".mat-screen")).length);
  await open(page, "tap", 2, "/");
  await page.reload();
  await page.locator(".laid-card").first().waitFor();
  expect(await moving()).toBe(0);
  await page.getByRole("button", { name: PATTERNS[TARGET]!, exact: true }).click();
  await page.getByRole("status").waitFor();
  expect(await moving()).toBe(0);
  await expect(page.locator(".filled")).toHaveText("より");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator(".review-count", { hasText: "1 due" }).waitFor();
  await page.getByRole("button", { name: "Cards down" }).click();
  expect(await moving()).toBe(0);
});
