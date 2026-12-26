import { expect, test, type Page } from "@playwright/test";

const SIZES = [
  { width: 360, height: 560 },
  { width: 390, height: 664 },
  { width: 430, height: 800 },
  { width: 780, height: 340 },
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
];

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
      { text: "雨", reading: "あめ", wordId: cards[0]!.studyItemId, highlight: "batch" },
      { text: "が降りそうだったので、たろうは駅前の小さな喫茶店に入りました。", reading: null, wordId: null, highlight: null },
    ],
    translation: "It looked like rain, so Taro went into the small café by the station.",
  })),
};

const open = async (page: Page, path = "/learn") => {
  const story = { status: { status: "writing" } as object };
  const completed: { answers: { taken?: string; facets: { input: string; attempts: string[] }[] }[] }[] = [];
  const json = (url: string, body: () => object) => page.route(url, (route) => route.fulfill({ json: body() }));
  await json("**/api/learn/state", () => ({ activeLevels: ["N5"], batchSize: 5, nextText: { done: 0, every: 3 } }));
  await json("**/api/learn/batch", () => ({ preferences: { convertRomaji: true, explanations: "english" }, items: [itemOf(0), itemOf(1), itemOf(3)] }));
  await json("**/api/learn/batch-text?*", () => story.status);
  await json("**/api/learn/batch-text/read", () => ({ read: true }));
  await json("**/api/learn/lookups", () => ({ label: "雨", reading: "あめ", meanings: ["rain"] }));
  await page.route("**/api/learn/complete", (route) => {
    completed.push(route.request().postDataJSON());
    return route.fulfill({ json: { recorded: 3, story: { status: "writing", cards: [0, 1, 3].map((n) => ({ studyItemId: cards[n]!.studyItemId, pattern: PATTERNS[n] })) } } });
  });
  await page.goto(path);
  await expect(page.getByRole("heading", { name: "3 new cards" })).toBeVisible();
  return { completed, story };
};

const problems = async (page: Page) => {
  await page.waitForTimeout(600);
  return page.evaluate(() => {
    const found: string[] = [];
    const bar = document.querySelector(".karuta-bar")!.getBoundingClientRect();
    for (const box of document.querySelectorAll(".karuta, .karuta-stage, .table-body")) if (box.scrollWidth > box.clientWidth) found.push(`${box.className} scrolls sideways`);
    for (const box of document.querySelectorAll(".karuta-stage, .mat-screen")) if (box.scrollTop + box.scrollLeft > 0) found.push(`${box.className} has slid by ${box.scrollLeft}, ${box.scrollTop}`);
    for (const sentence of document.querySelectorAll(".reading-ja")) {
      if (sentence.scrollWidth > sentence.clientWidth + 2 || sentence.scrollHeight > sentence.clientHeight + 2) found.push(`cut: ${sentence.textContent}`);
    }
    for (const fixed of document.querySelectorAll(".writing, .lesson-front")) if (fixed.scrollHeight > fixed.clientHeight + 2) found.push(`${fixed.className} is cut`);
    const sheet = document.querySelector(".reading-sheet");
    if (sheet && sheet.scrollHeight > sheet.clientHeight + 1) found.push("the story is cut across");
    if (document.querySelector(".mat-panel")!.getBoundingClientRect().bottom > innerHeight + 1) found.push("the actions are off the screen");
    const top = document.querySelector(".table-body, .reading-card, .writing, .sheet-place > *")!.getBoundingClientRect();
    if (top.top < bar.bottom - 1 && top.left < bar.right) found.push("the bar covers the screen");
    for (const target of document.querySelectorAll(".btn, .panel-button, .source-choice, .grab:enabled, .lesson-front button, .mat-panel .input")) {
      const { width, height } = target.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`${target.textContent} is ${Math.round(width)}x${Math.round(height)}`);
    }
    return found;
  });
};

const SHOTS = process.env.LEARN_SHOTS;

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    const check = async (page: Page, step: string, main: string) => {
      expect(await problems(page), step).toEqual([]);
      await expect(page.getByRole("button", { name: main, exact: true })).toBeInViewport({ ratio: 1 });
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${step}-${viewport.width}.jpg`, type: "jpeg", quality: 85 });
    };

    test("every step of a batch fits, from the start to the last card taken", async ({ page }) => {
      const { completed, story } = await open(page);
      await check(page, "1-start", "Start");
      await page.getByRole("button", { name: "Start", exact: true }).click();
      for (const last of [false, false, true]) {
        await expect(page.getByText("Apartments far from the station")).toHaveCount(0);
        if (!last) await check(page, "2-front", "Turn it over");
        await page.getByRole("button", { name: "Turn it over" }).click();
        await expect(page.getByText("Apartments far from the station")).toBeVisible();
        await check(page, "3-back", last ? "Start quiz" : "Next");
        await page.getByRole("button", { name: last ? "Start quiz" : "Next", exact: true }).click();
      }

      const take = (pattern: string) => page.getByRole("button", { name: pattern, exact: true }).click();
      await check(page, "4-quiz", "Cards down");
      await take("たい");
      await check(page, "5-miss", "Next");
      await page.getByRole("button", { name: "Next" }).click();
      await take(PATTERNS[1]!);
      await check(page, "6-right", "Next");
      await page.getByRole("button", { name: "Next" }).click();
      await take(PATTERNS[3]!);
      await page.getByRole("button", { name: "Next" }).click();
      await page.getByRole("button", { name: "Cards down" }).click();
      await expect(page.getByLabel("Answer")).toBeFocused();
      await check(page, "7-type", "Check");
      await page.getByLabel("Answer").fill("より");
      await page.getByRole("button", { name: "Check" }).click();
      await page.getByRole("button", { name: "Next" }).click();

      await expect(page.getByText("Writing it with your new cards")).toHaveAttribute("aria-current", "step");
      await check(page, "8-writing", "Skip reading");
      expect(completed).toHaveLength(1);
      expect(completed[0]!.answers.map((a) => a.taken)).toEqual([cards[1]!.studyItemId, cards[3]!.studyItemId, undefined]);
      expect(completed[0]!.answers[2]!.facets[0]).toMatchObject({ input: "より", attempts: ["たい"] });
      story.status = { status: "checking" };
      await expect(page.getByText("Checking it")).toHaveAttribute("aria-current", "step");
      story.status = { status: "ready", textId: cards[0]!.studyItemId, text: STORY };
      await expect(page.getByRole("heading", { name: STORY.title })).toBeVisible();
      await page.getByRole("button", { name: "雨" }).first().click();
      await expect(page.getByRole("status", { name: "Lookup" })).toBeInViewport({ ratio: 1 });
      await check(page, "9-story", "Done");
      await page.getByRole("button", { name: "Show translation" }).first().click();
      await expect(page.getByRole("status", { name: "Translation" })).toBeInViewport({ ratio: 1 });
      await check(page, "9-translation", "Done");
      await page.getByRole("button", { name: "Done", exact: true }).click();
      await expect(page.getByRole("heading", { name: "3 learned" })).toBeVisible();
      await expect(page.getByText("Next story: 0 / 3 batches")).toBeVisible();
      await check(page, "a-tally", "Keep going");
    });
  });
}
