import { expect, test, type Page } from "@playwright/test";

const SIZES = [
  { width: 360, height: 560 },
  { width: 390, height: 664 },
  { width: 430, height: 800 },
  { width: 780, height: 340 },
  { width: 768, height: 1024 },
  { width: 1220, height: 560 },
  { width: 1280, height: 800 },
];

const LOOKS = ["tatami", "indigo", "felt", "snow"].flatMap((palette) => ["light", "dark"].map((mode) => ({ palette, mode })));

const PATTERNS = ["より", "ながら", "てもいいですか", "といったらありはしない", "たい", "てください", "ています", "に限ったことではない"];
const cards = PATTERNS.map((pattern, i) => ({ studyItemId: `00000000-0000-4000-8000-00000000000${i}`, pattern, meaning: `Expresses the idea number ${i} in a line about as long as they get in the data.` }));

const EXAMPLES = [
  { before: "駅から遠いアパートは、駅に近いアパート", target: "より", after: "家賃がずっと安いので、学生に人気があります。", translationEn: "Apartments far from the station are popular with students because the rent is much lower than for ones close to it." },
  { before: "電車の", target: "ほうが", after: "バスより速いです。", translationEn: "The train is faster than the bus." },
  { before: "昨日", target: "より", after: "今日のほうがずっと寒いから、コートを着て出かけましょう。", translationEn: "It is much colder today than yesterday, so let's put on a coat before we go out." },
];

const itemOf = (n: number) => {
  const { studyItemId, pattern, meaning } = cards[n]!;
  const [first] = EXAMPLES;
  return {
    lesson: {
      studyItemId, title: `〜${pattern}`, pattern, meaning,
      formation: ["Noun + より + Noun + のほうが", "Verb (plain form) + より"], casualForms: ["よか"],
      notes: "Puts the thing being compared against first, and the one that wins second.",
      japaneseExplanation: "二つのものをくらべて、どちらがもっとそうかを言うときに使います。",
      examples: EXAMPLES,
    },
    prompt: {
      studyItemId, exampleId: `example-${n}`, sentence: { before: first!.before, target: first!.target, after: first!.after }, translationEn: first!.translationEn, japaneseExplanation: null,
      facets: [{ facet: "cloze", answerData: { facet: "japanese", accepted: [{ id: "a", written: "より" }], alternates: [], knownWrong: [] } }],
      cards,
    },
  };
};

const STORY = {
  title: "雨の日の駅前と小さな喫茶店",
  sentences: Array.from({ length: 9 }, (_, i) => ({
    id: `00000000-0000-4000-8000-0000000000a${i}`,
    runs: [
      { text: "雨", reading: "あめ", wordId: cards[0]!.studyItemId, highlight: null, card: null },
      { text: "が降りそうだった", reading: null, wordId: null, highlight: null, card: null },
      { text: i % 2 ? "より" : "ながら", reading: null, wordId: null, highlight: null, card: cards[i % 2 ? 0 : 1]!.studyItemId },
      { text: "、たろうは駅前の小さな喫茶店に入りました。", reading: null, wordId: null, highlight: null, card: null },
    ],
    translation: "It looked like rain, so Taro went into the small café by the station.",
  })),
};

type Look = (typeof LOOKS)[number];
const open = async (page: Page, look: Look = { palette: "tatami", mode: "light" }) => {
  await page.addInitScript((theme) => localStorage.setItem("ibbun.theme", JSON.stringify(theme)), look);
  const story = { status: { status: "writing" } as object };
  const completed: { answers: { taken?: string; facets: { input: string; attempts: string[] }[] }[] }[] = [];
  const json = (url: string, body: () => object) => page.route(url, (route) => route.fulfill({ json: body() }));
  await json("**/api/learn/state", () => ({ activeLevels: ["N5"], batchSize: 5, nextText: { done: 0, every: 3 }, stories: "on", doneForToday: false }));
  await json("**/api/learn/batch", () => ({ preferences: { convertRomaji: true, explanations: "english" }, items: [itemOf(0), itemOf(1), itemOf(3)] }));
  await json("**/api/learn/batch-text?*", () => story.status);
  await json("**/api/learn/batch-text/read", () => ({ read: true }));
  await json("**/api/learn/start", () => ({ started: true }));
  await json("**/api/learn/lookups", () => ({ label: "雨", reading: "あめ", meanings: ["rain"] }));
  await page.route("**/api/learn/complete", (route) => {
    completed.push(route.request().postDataJSON());
    return route.fulfill({ json: { recorded: 3, story: { status: "writing", cards: [0, 1, 3].map((n) => ({ ...cards[n]!, formation: ["Noun + より + Noun + のほうが", "Verb (plain form) + より"] })) } } });
  });
  await page.goto("/learn");
  await expect(page.locator("html")).toHaveAttribute("data-palette", look.palette);
  await expect(page.locator("html")).toHaveAttribute("data-mode", look.mode);
  await expect(page.getByRole("heading", { name: "3 new cards" })).toBeVisible();
  return { completed, story };
};

const problems = async (page: Page) => {
  await page.waitForTimeout(900);
  return page.evaluate(() => {
    const found: string[] = [];
    const bar = document.querySelector(".karuta-bar")!.getBoundingClientRect();
    for (const box of document.querySelectorAll(".karuta, .karuta-stage, .table-body, .sheet-aside")) if (box.scrollWidth > box.clientWidth + 1) found.push(`${box.className} scrolls sideways`);
    for (const box of document.querySelectorAll(".karuta-stage, .mat-screen")) if (box.scrollTop + box.scrollLeft > 0) found.push(`${box.className} has slid by ${box.scrollLeft}, ${box.scrollTop}`);
    for (const text of document.querySelectorAll(".reading-ja, .grab-card, .lesson-back, .story-steps")) {
      if (text.scrollWidth > text.clientWidth + 2 || text.scrollHeight > text.clientHeight + 2) found.push(`cut: ${text.textContent}`);
    }
    for (const card of document.querySelectorAll(".grab-card")) if (Math.abs(card.getBoundingClientRect().width - card.parentElement!.getBoundingClientRect().width) > 2 && !card.closest(".lesson")) found.push(`narrow card: ${card.textContent}`);
    const title = document.querySelector(".session-title:not(:empty)");
    if (title && (title.scrollWidth > title.clientWidth + 1 || title.getBoundingClientRect().bottom > bar.bottom + 1)) found.push(`the title is cut: ${title.textContent}`);
    const sheet = document.querySelector(".reading-sheet");
    if (sheet && sheet.scrollHeight > sheet.clientHeight + 1) found.push("the story is cut across");
    const top = document.querySelector(".table-body, .reading-card, .sheet-place > *")!.getBoundingClientRect();
    if (top.top < bar.bottom - 1 && top.left < bar.right) found.push("the bar covers the screen");
    for (const target of document.querySelectorAll(".btn, .sheet-switch, .source-choice, .grab:enabled, .lesson-front button, .mat-panel .input")) {
      const { width, height } = target.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`${target.textContent} is ${Math.round(width)}x${Math.round(height)}`);
    }
    for (const box of document.querySelectorAll<HTMLElement>("main *")) {
      const { overflowX, overflowY } = getComputedStyle(box);
      const scrolls = [overflowX, overflowY].some((o) => o === "auto" || o === "scroll");
      const border = parseFloat(getComputedStyle(box).borderLeftWidth) + parseFloat(getComputedStyle(box).borderRightWidth);
      if (scrolls && box.offsetWidth - box.clientWidth > border + 1) found.push(`${box.className} shows a scrollbar`);
    }
    return found;
  });
};

const faint = (page: Page) =>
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
      if (color[3]! > 250) return color;
      const below = under(el.parentElement);
      return below.map((c, i) => (i === 3 ? 255 : c + (color[i]! - c) * (color[3]! / 255)));
    };
    const found: string[] = [];
    for (const el of document.querySelectorAll(".mat-screen *, .karuta-bar *")) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own || !el.checkVisibility() || el.closest(".lesson-behind[aria-hidden=true]")) continue;
      const [a, b] = [light(rgb(getComputedStyle(el).color)), light(under(el))].sort((x, y) => y - x);
      const ratio = (a! + 0.05) / (b! + 0.05);
      if (ratio < 4.5) found.push(`${el.textContent!.slice(0, 30)}: ${ratio.toFixed(2)}`);
    }
    return found;
  });

const moving = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && Number(a.effect!.getComputedTiming().duration) > 10).map((a) => (a.effect as KeyframeEffect).target!.className));

const dealing = (page: Page) => page.evaluate(() => document.getAnimations().some((a) => a.playState === "running" && (a.effect as KeyframeEffect).target!.matches(".grab, .grab-back")));

const SHOTS = process.env.LEARN_SHOTS;

test.describe.configure({ timeout: 90_000 });

type Check = (step: string, main: string | null) => Promise<void>;

const batch = async (page: Page, { completed, story }: Awaited<ReturnType<typeof open>>, check: Check) => {
  const press = async (name: string) => {
    await expect.poll(() => dealing(page)).toBe(false);
    await page.getByRole("button", { name, exact: true }).click();
  };
  await check("1-start", "Start");
  await press("Start");
  for (const last of [false, false, true]) {
    await expect(page.getByText("Apartments far from the station")).toHaveCount(0);
    if (!last) await check("2-front", "Turn it over");
    await press("Turn it over");
    await expect(page.getByText("Apartments far from the station")).toBeVisible();
    const next = last ? "Take the three cards" : "Next card";
    await check("3-back", next);
    await press(next);
  }

  await check("4-quiz", "Cards down");
  await press("たい");
  await check("5-miss", "Next");
  await press("Next");
  await press(PATTERNS[1]!);
  await expect(page.locator(".filled")).toBeVisible();
  await check("6-right", "Next");
  await press("Next");
  await press(PATTERNS[3]!);
  await press("Next");
  await press("Cards down");
  await expect(page.getByLabel("Answer")).toBeFocused();
  await check("7-type", "Check");
  await page.getByLabel("Answer").fill("より");
  await press("Check");
  await press("Next");

  await expect(page.getByText("Writing it with your new cards")).toHaveAttribute("aria-current", "step");
  await check("8-writing", null);
  expect(completed).toHaveLength(1);
  expect(completed[0]!.answers.map((a) => a.taken)).toEqual([cards[1]!.studyItemId, cards[3]!.studyItemId, undefined]);
  expect(completed[0]!.answers[2]!.facets[0]).toMatchObject({ input: "より", attempts: ["たい"] });
  story.status = { status: "checking" };
  await expect(page.getByText("Checking it")).toHaveAttribute("aria-current", "step");
  story.status = { status: "ready", textId: cards[0]!.studyItemId, text: STORY };
  await expect(page.getByRole("heading", { name: STORY.title })).toBeVisible();
  await check("9-story", "Done");
  await page.getByRole("button", { name: "雨" }).first().click();
  await expect(page.getByRole("status", { name: "Lookup" })).toBeInViewport({ ratio: 1 });
  await check("9-word", "Done");
  await page.locator("[data-highlight=card]").first().click();
  await expect(page.getByRole("status", { name: "Card" })).toBeVisible();
  await check("9-card", "Done");
  await page.getByRole("button", { name: "Show translation" }).first().click();
  await expect(page.getByRole("status", { name: "Translation" })).toBeInViewport({ ratio: 1 });
  await press("Done");
  await expect(page.getByRole("heading", { name: "3 learned" })).toBeVisible();
  await expect(page.getByText("Next story: 0 / 3 batches")).toBeVisible();
  await check("a-tally", "Keep going");
};

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test("every step of a batch fits, from the start to the last card taken", async ({ page }) => {
      await batch(page, await open(page), async (step, main) => {
        expect(await problems(page), step).toEqual([]);
        if (main) await expect(page.getByRole("button", { name: main, exact: true })).toBeInViewport({ ratio: 1 });
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${step}-${viewport.width}.jpg`, type: "jpeg", quality: 85 });
      });
    });
  });
}

for (const viewport of SIZES) {
  test(`the start of the biggest batch fits at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page);
    await page.route("**/api/learn/batch", (route) => route.fulfill({ json: { preferences: { convertRomaji: true, explanations: "english" }, items: Array.from({ length: 20 }, (_, n) => itemOf(n % 8)) } }));
    await page.reload();
    await expect(page.getByRole("heading", { name: "20 new cards" })).toBeVisible();
    expect(await problems(page)).toEqual([]);
  });
}

test("the start page stands in the middle, and another level shows at once", async ({ page }) => {
  await open(page);
  await page.route("**/api/learn/levels", (route) => route.fulfill({ json: { activeLevels: ["N4"], batchSize: 5, nextText: { done: 0, every: 3 }, stories: "on", doneForToday: false } }));
  let arrive = () => {};
  const asked = new Promise<void>((resolve) => (arrive = resolve));
  await page.route("**/api/learn/batch?level=N4", async (route) => {
    await asked;
    await route.fulfill({ json: { preferences: { convertRomaji: true, explanations: "english" }, items: [itemOf(0)] } });
  });
  const middle = (selector: string) => page.locator(selector).evaluate((el) => (({ left, width }) => left + width / 2)(el.getBoundingClientRect()));
  for (const part of [".learn-start h1", ".source", ".learn-fan", ".learn-start > .btn"]) expect(Math.abs((await middle(part)) - (await middle(".table-body"))), part).toBeLessThan(12);
  await page.getByText("N4", { exact: true }).click();
  await expect(page.getByRole("radio", { name: "N4" })).toBeChecked();
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeDisabled();
  arrive();
  await expect(page.getByRole("heading", { name: "1 new card" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeEnabled();
});

for (const look of LOOKS) {
  test(`every text of a batch is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    await batch(page, await open(page, look), async (step) => {
      await page.waitForTimeout(step === "9-story" ? 3000 : 900);
      expect(await faint(page), step).toEqual([]);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${step}-${look.palette}-${look.mode}.jpg`, type: "jpeg", quality: 85 });
    });
  });
}

test("nothing moves in a batch under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await batch(page, await open(page), async (step) => expect(await moving(page), step).toEqual([]));
});

test("a story is inked in line by line", async ({ page }) => {
  await batch(page, await open(page), async (step) => {
    if (step === "9-story") expect(await moving(page)).not.toEqual([]);
  });
});

test("a story that is late says so on its sheet, and Done goes on to the Tally", async ({ page }) => {
  await open(page);
  await page.route("**/api/learn/batch-text?*", (route) => route.fulfill({ status: 503, json: { message: "down" } }));
  const press = async (name: string) => {
    await expect.poll(() => dealing(page)).toBe(false);
    await page.getByRole("button", { name, exact: true }).click();
  };
  await press("Start");
  for (const next of ["Next card", "Next card", "Take the three cards"]) {
    await press("Turn it over");
    await press(next);
  }
  for (const pattern of [PATTERNS[0]!, PATTERNS[1]!, PATTERNS[3]!]) {
    await press(pattern);
    await press("Next");
  }
  await expect(page.getByText(/taking longer than usual/)).toBeInViewport({ ratio: 1 });
  expect(await problems(page)).toEqual([]);
  await press("Done");
  await expect(page.getByRole("heading", { name: "3 learned" })).toBeVisible();
});
