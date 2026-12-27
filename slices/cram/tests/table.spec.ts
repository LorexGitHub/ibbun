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

const PATTERNS = ["てください", "たい", "より", "ています", "ながら", "てもいいですか", "といったらありはしない", "に限ったことではない", "は", "が", "ので", "から", "まで", "だけ", "しか", "ば"];
const TARGET = 2;
const id = (n: number) => `00000000-0000-4000-8000-0000000000${n + 10}`;
const example = (n: number) => `00000000-0000-4000-8000-0000000001${n + 10}`;
const long = "Expresses the idea in a line about as long as they get in the data.";
const items = PATTERNS.map((pattern, n) => ({ id: id(n), type: "grammar_point", level: "N5", label: `〜${pattern}`, pattern, reading: null, meaning: n % 2 ? "while doing" : long, mastery: "new" }));
const cards = PATTERNS.slice(0, 8).map((pattern, n) => ({ studyItemId: id(n), pattern, meaning: long }));

const question = (asked: string) => ({
  studyItemId: asked,
  exampleId: example(0),
  sentence: { before: "駅から遠いアパートは、駅に近いアパート", target: PATTERNS[items.findIndex((i) => i.id === asked)], after: "家賃がずっと安いので、学生に人気があります。" },
  translationEn: "Apartments far from the station are popular with students because the rent is much lower than for ones close to it.",
  hint: "Compare the two apartments.",
  facets: [{ facet: "japanese", label: "The missing Japanese", answerData: { facet: "japanese", accepted: [{ id: "a", written: "より" }], alternates: [], knownWrong: [] } }],
  cards,
});

const SHOTS = process.env.CRAM_SHOTS;
const shoot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

const serve = async (page: Page) => {
  const taken: string[] = [];
  await page.route("**/api/cram/items?**", (route) => route.fulfill({ json: items }));
  await page.route("**/api/cram/items/*/question", (route) => route.fulfill({ json: question(route.request().url().split("/").at(-2)!) }));
  await page.route("**/api/cram/answers", (route) => {
    const request = route.request().postDataJSON();
    if (request.taken) taken.push(request.taken);
    const passed = request.taken === request.studyItemId || request.facets[0].input === "より";
    return route.fulfill({ json: { status: "graded", passed, results: [{ facet: "japanese", outcome: passed ? "pass" : "fail" }] } });
  });
  return taken;
};

const wear = (page: Page, look: { palette: string; mode: string }) => page.addInitScript((theme) => localStorage.setItem("ibbun.theme", JSON.stringify(theme)), look);

const openShelf = async (page: Page) => {
  const taken = await serve(page);
  await page.goto("/cram");
  await expect(page.locator(".cram-pick")).toHaveCount(items.length);
  await page.waitForTimeout(1000);
  return taken;
};

const openPractice = async (page: Page, asked: number[]) => {
  const taken = await serve(page);
  await page.goto(`/cram?items=${asked.map(id).join(",")}`);
  await expect(page.locator(".cram-card")).toHaveCount(cards.length);
  await page.waitForTimeout(900);
  return taken;
};

const pick = (page: Page, n: number) => page.locator(".cram-pick").nth(n);
const card = (page: Page, n: number) => page.getByRole("group", { name: "Cards on the mat" }).getByRole("button", { name: PATTERNS[n]!, exact: true });
const next = (page: Page) => page.getByRole("button", { name: "Next" });

const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    for (const part of document.querySelectorAll(".karuta, .karuta-stage, .table-body")) if (part.scrollWidth > part.clientWidth + 1) found.push(`${part.className} scrolls sideways`);
    for (const part of document.querySelectorAll(".karuta *")) {
      if (part instanceof HTMLElement && part.scrollHeight > part.clientHeight && /auto|scroll/.test(getComputedStyle(part).overflow) && getComputedStyle(part).scrollbarWidth !== "none" && part.offsetWidth - part.clientWidth > 4) found.push(`${part.className} shows a scrollbar`);
    }
    for (const text of document.querySelectorAll(".reading-ja, .reading-en, .grab-card, .cram-panel, .cram-pick, .cram-dock, .cram-skipped")) {
      if (text.scrollWidth > text.clientWidth + 2 || text.scrollHeight > text.clientHeight + 2) found.push(`cut: ${text.className} ${text.textContent}`);
    }
    const pen = document.createElement("canvas").getContext("2d")!;
    for (const field of document.querySelectorAll<HTMLInputElement>(".cram-typed .input, .cram-filters .input")) {
      const { fontWeight, fontSize, fontFamily } = getComputedStyle(field, "::placeholder");
      const { paddingLeft, paddingRight } = getComputedStyle(field);
      pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
      if (pen.measureText(field.placeholder).width > field.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)) found.push(`cut: ${field.placeholder}`);
    }
    const parts = [".cram-count", ".karuta-aside", ".cram-sentence", ".cram-mat", ".cram-panel", ".cram-over > *", ".table-body", ".table-screen > .mat-panel"].flatMap((selector) =>
      [...document.querySelectorAll(selector)].filter((el) => getComputedStyle(el).visibility === "visible").map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return { selector, at: selector === ".cram-count" ? range.getBoundingClientRect() : el.getBoundingClientRect() };
      }),
    );
    for (const [i, one] of parts.entries()) {
      if (one.at.bottom > innerHeight + 1 || one.at.top < -1) found.push(`${one.selector} is off the screen`);
      for (const two of parts.slice(i + 1)) {
        const across = Math.min(one.at.right, two.at.right) - Math.max(one.at.left, two.at.left);
        const down = Math.min(one.at.bottom, two.at.bottom) - Math.max(one.at.top, two.at.top);
        if (one.selector !== two.selector && across > 1 && down > 1) found.push(`${one.selector} is under ${two.selector}`);
      }
    }
    const table = document.querySelector(".cram-mat")?.getBoundingClientRect();
    for (const laid of document.querySelectorAll(".cram-place:not([data-raised])")) {
      const { top, bottom, left, right } = laid.getBoundingClientRect();
      if (top < table!.top - 1 || bottom > table!.bottom + 1 || left < 0 || right > innerWidth) found.push(`a card leaves the mat: ${laid.textContent}`);
    }
    for (const won of document.querySelectorAll(".cram-fan li")) {
      const { left, right } = won.getBoundingClientRect();
      if (left < 0 || right > innerWidth) found.push(`a card leaves the fan: ${won.textContent}`);
    }
    for (const target of document.querySelectorAll(".cram :is(button, a, .input, select), .cram-dock .btn, .cram-place:enabled, .karuta-bar :is(.btn, .where-to, .who), .cram-panel :is(.btn, .input), .cram-ways .btn, .rail a")) {
      const { width, height } = target.getBoundingClientRect();
      if (width > 0 && (width < 44 || height < 44)) found.push(`${target.textContent} is ${Math.round(width)}x${Math.round(height)}`);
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
    for (const el of document.querySelectorAll(".karuta-bar *, .mat-screen *, .rail *, .app-footer *")) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own || !el.checkVisibility() || el.closest("[data-down] .cram-front")) continue;
      const at = ratio(getComputedStyle(el).color, el);
      if (at < 4.5) found.push(`${el.textContent}: ${at.toFixed(2)}`);
    }
    for (const field of document.querySelectorAll<HTMLInputElement>(".mat-screen .input")) {
      const at = ratio(getComputedStyle(field, "::placeholder").color, field);
      if (at < 4.5) found.push(`${field.placeholder}: ${at.toFixed(2)}`);
    }
    return found;
  });

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test("the shelf fits, with nothing and with much chosen", async ({ page }) => {
      await openShelf(page);
      await shoot(page, `shelf-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
      await expect(page.getByRole("button", { name: "Practise" })).toBeInViewport({ ratio: 1 });
      await page.getByRole("button", { name: "Choose all" }).click();
      await expect(page.getByText("16 chosen")).toBeInViewport({ ratio: 1 });
      await pick(page, 1).click();
      await page.waitForTimeout(800);
      await shoot(page, `chosen-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
      await page.getByRole("searchbox", { name: "Search" }).fill("than");
      expect.soft(await problems(page)).toEqual([]);
    });

    test("practice fits before and after a tap, a miss and typing", async ({ page }) => {
      await openPractice(page, [TARGET]);
      await shoot(page, `tap-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
      await page.getByRole("button", { name: "Hint" }).click();
      expect.soft(await problems(page)).toEqual([]);
      await card(page, 7).click();
      await expect(next(page)).toBeInViewport({ ratio: 1 });
      await page.waitForTimeout(800);
      await shoot(page, `miss-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);

      await openPractice(page, [TARGET]);
      await page.getByRole("button", { name: "Cards down" }).click();
      const field = page.getByLabel("The missing Japanese");
      await expect(field).toBeFocused();
      await page.waitForTimeout(700);
      await shoot(page, `type-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
      await field.fill("q");
      await page.getByRole("button", { name: "Check" }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      expect.soft(await problems(page)).toEqual([]);
      await field.fill("より");
      await page.getByRole("button", { name: "Check" }).click();
      await expect(next(page)).toBeInViewport({ ratio: 1 });
      await expect(page.locator(".filled")).toHaveText("より");
      await page.waitForTimeout(400);
      await shoot(page, `right-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
    });

    test("every card can be tapped, and the end fits", async ({ page }) => {
      const taken = await openPractice(page, Array.from({ length: 8 }, () => TARGET));
      for (const [n] of cards.entries()) {
        await card(page, n).click();
        await next(page).click();
        await page.waitForTimeout(900);
      }
      expect(taken).toEqual(cards.map((c) => c.studyItemId));
      await expect(page.getByRole("heading", { name: "Practice over" })).toBeVisible();
      await page.waitForTimeout(700);
      await shoot(page, `done-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
      for (const way of [page.getByRole("button", { name: "Choose more" }), page.getByRole("link", { name: "Back to Today" })]) await expect(way).toBeInViewport({ ratio: 1 });
    });

    test("the end fits when nothing could be practised", async ({ page }) => {
      await serve(page);
      await page.route("**/api/cram/items/*/question", (route) => route.fulfill({ status: 404, json: { message: "nothing to practise" } }));
      await page.goto(`/cram?items=${items.map((i) => i.id).join(",")}`);
      await expect(page.getByRole("heading", { name: "Nothing to practise" })).toBeVisible();
      await page.waitForTimeout(700);
      await shoot(page, `nothing-${viewport.width}`);
      expect.soft(await problems(page)).toEqual([]);
    });
  });
}

for (const look of LOOKS) {
  test(`every text is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    await wear(page, look);
    const check = async (name: string) => {
      await shoot(page, `${name}-${look.palette}-${look.mode}`);
      expect.soft(await faint(page), name).toEqual([]);
    };
    await openShelf(page);
    await expect(page.locator("html")).toHaveAttribute("data-palette", look.palette);
    await expect(page.locator("html")).toHaveAttribute("data-mode", look.mode);
    await check("shelf");
    for (const n of [2, 4, 5]) await pick(page, n).click();
    await page.waitForTimeout(800);
    await check("chosen");
    await page.getByRole("button", { name: "Practise" }).click();
    await expect(page.locator(".cram-card")).toHaveCount(cards.length);
    await page.waitForTimeout(900);
    await check("tap");
    await card(page, 7).click();
    await page.waitForTimeout(900);
    await check("miss");
    await next(page).click();
    await page.getByRole("button", { name: "Cards down" }).click();
    await page.waitForTimeout(700);
    await check("type");
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await check("alert");
    await page.getByLabel("The missing Japanese").fill("より");
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.locator(".filled")).toBeVisible();
    await page.waitForTimeout(400);
    await check("right");
    await next(page).click();
    await page.getByRole("button", { name: "Show answer" }).click();
    await next(page).click();
    await expect(page.getByRole("heading", { name: "Practice over" })).toBeVisible();
    await page.waitForTimeout(1200);
    await check("done");
  });
}

test("a chosen card flies from the shelf into the panel", async ({ page }) => {
  await openShelf(page);
  await pick(page, 1).click();
  const tops = await page.evaluate(async () => {
    const seen: number[] = [];
    const mini = document.querySelector(".cram-tray > span")!;
    while (mini.getAnimations().length > 0) {
      seen.push(mini.getBoundingClientRect().top);
      await new Promise(requestAnimationFrame);
    }
    return [...seen, mini.getBoundingClientRect().top];
  });
  expect(tops.length).toBeGreaterThan(5);
  expect(tops.at(-1)! - tops[0]!).toBeGreaterThan(100);
});

test("a right card flies from the mat into the gap", async ({ page }) => {
  await openPractice(page, [TARGET, TARGET]);
  await card(page, TARGET).click();
  const away = await page.evaluate(async () => {
    const middle = (el: Element) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      return [left + width / 2, top + height / 2] as const;
    };
    const seen: number[] = [];
    while (!document.querySelector(".filled")) {
      const [flying, gap] = [document.querySelector("[data-asked]"), document.querySelector(".gap")];
      if (flying && gap) seen.push(Math.hypot(middle(flying)[0] - middle(gap)[0], middle(flying)[1] - middle(gap)[1]));
      await new Promise(requestAnimationFrame);
    }
    return seen;
  });
  expect(away.length).toBeGreaterThan(5);
  expect(away.at(-1)!).toBeLessThan(away[0]! / 4);
});

test("nothing moves under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const moving = () => page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getComputedTiming().duration !== 0 && a.playState === "running" && (a.effect as KeyframeEffect).target?.closest(".mat-screen")).map((a) => (a.effect as KeyframeEffect).target!.outerHTML.slice(0, 120)));
  await serve(page);
  await page.goto("/cram");
  await pick(page, TARGET).waitFor();
  expect(await moving()).toEqual([]);
  await pick(page, TARGET).click();
  await pick(page, 1).click();
  expect(await moving()).toEqual([]);
  await page.getByRole("button", { name: "Practise" }).click();
  await page.locator(".cram-card").first().waitFor();
  expect(await moving()).toEqual([]);
  await card(page, TARGET).click();
  await page.getByRole("status").waitFor();
  expect(await moving()).toEqual([]);
  await expect(page.locator(".filled")).toHaveText("より");
  await next(page).click();
  await page.getByRole("button", { name: "Cards down" }).click();
  expect(await moving()).toEqual([]);
  await page.getByRole("button", { name: "Show answer" }).click();
  await next(page).click();
  await page.getByRole("heading", { name: "Practice over" }).waitFor();
  expect(await moving()).toEqual([]);
});
