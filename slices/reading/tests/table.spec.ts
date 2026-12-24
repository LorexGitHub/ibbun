import { expect, test, type Page } from "@playwright/test";

const SIZES = [
  { width: 360, height: 560 },
  { width: 390, height: 664 },
  { width: 430, height: 800 },
  { width: 780, height: 340 },
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
];
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [TEXT, NEXT, PASSAGE, WORD] = [ID(1), ID(2), ID(3), ID(4)] as const;
const PATTERNS = ["より", "ながら", "てもいいですか", "といったらありはしない", "たい", "に限ったことではない"];
const cards = PATTERNS.map((pattern, i) => ({ id: ID(10 + i), pattern }));

const plain = (text: string, reading: string | null = null) => ({ text, reading, wordId: null, grammar: null });
const word = (text: string, reading: string) => ({ text, reading, wordId: WORD, grammar: null });
const seen = new Map<number, number>();
const point = (n: number, text: string, kind: "batch" | "earlier" = "batch") => {
  const occurrence = seen.get(n) ?? 0;
  seen.set(n, occurrence + 1);
  return { text, reading: null, wordId: null, grammar: { id: ID(10 + n), kind, occurrence } };
};
const LINES = Array.from({ length: 4 }, () => [
  [word("雨", "あめ"), plain("が降りそうだったので、たろうは駅前の小さな喫茶店に入りました。")],
  [plain("家"), point(0, "より"), plain("静かで、本を読み"), point(1, "ながら"), plain("コーヒーを飲む人が何人もいました。")],
  [plain("「ここに座っ"), point(2, "てもいいですか"), plain("。」と、たろうは"), word("窓", "まど"), plain("のそばの席を見て聞きました。")],
  [plain("その日のコーヒーのおいしさ"), point(3, "といったらありはしない"), plain("と、たろうは今でも友だちに話します。")],
  [plain("また行き"), point(4, "たい", "earlier"), plain("と思いました。")],
]).flat();

const TITLE = "雨の日の駅前と小さな喫茶店";
const text = {
  batchTextId: TEXT, confidence: "medium", marks: [], passageId: PASSAGE, title: TITLE, episode: { level: "N5", number: 4 },
  cards: cards.slice(0, 5), credits: [], sentences: LINES.map((runs, i) => ({ id: ID(100 + i), runs })),
};
const lookups = {
  word: { kind: "word", label: "雨", reading: "あめ", meanings: ["rain", "rainy weather", "the suit of rain in hanafuda"], level: "N5" },
  grammar_point: { kind: "grammar_point", id: cards[3]!.id, pattern: "〜といったらありはしない", meaning: "Nothing is more ... than this; there is no way to say how ... it is.", formation: ["い-Adjective + といったらありはしない", "Noun + といったらありはしない"], met: false },
};
const story = (n: number, title: string) => ({ id: ID(200 + n), episode: n, title, at: "2026-12-20T10:00:00Z" });
const lists = {
  lead: { opening: "雨が降りそうだったので、たろうは駅前の小さな喫茶店に入って、しばらく本を読みました。", cards: cards.slice(0, 5) },
  unread: [{ ...story(4, TITLE), id: TEXT, level: "N5" }, { ...story(5, "友だちの誕生日"), id: NEXT, level: "N5" }],
  levels: [
    { level: "N5", episodes: [story(1, "はじめての図書館で会った人"), story(2, "駅のホームで"), story(3, "夏休みの計画")] },
    { level: "unlevelled", episodes: [story(1, "旅")] },
  ],
};

const open = async (page: Page, path: string) => {
  const sent: { path: string; body: unknown }[] = [];
  await page.route("**/api/reading/**", (route) => {
    const request = route.request();
    const at = new URL(request.url()).pathname.replace("/api/reading", "");
    if (request.method() === "POST") sent.push({ path: at, body: request.postDataJSON() });
    if (at === "/episodes") return route.fulfill({ json: lists });
    if (at === `/batch-texts/${TEXT}`) return route.fulfill({ json: text });
    if (at === `/batch-texts/${TEXT}/read`) return route.fulfill({ json: { next: NEXT } });
    if (at === `/batch-texts/${TEXT}/marks`) return route.fulfill({ json: request.postDataJSON() });
    if (at === "/lookups") return route.fulfill({ json: request.postDataJSON().kind === "word" ? lookups.word : lookups.grammar_point });
    if (at === "/practice/options") return route.fulfill({ json: { clearedLevels: ["N5"], remaining: 4 } });
    if (at === "/practice/texts") return route.fulfill({ json: { texts: [{ id: ID(300), level: "N5", passageType: "email", length: "short", topic: null, at: "2026-12-20T10:00:00Z", title: "旅行のメモ" }] } });
    return route.fulfill({ status: 404, json: { message: "no such text" } });
  });
  await page.goto(path);
  return sent;
};

const problems = async (page: Page) => {
  await page.waitForTimeout(600);
  return page.evaluate(() => {
    const found: string[] = [];
    const bar = document.querySelector(".karuta-bar")!.getBoundingClientRect();
    const rail = document.querySelector(".rail")?.getBoundingClientRect();
    for (const box of document.querySelectorAll(".karuta, .karuta-stage, .table-body, .reader-panel, .reader-card")) if (box.scrollWidth > box.clientWidth + 1) found.push(`${box.className} scrolls sideways`);
    for (const box of document.querySelectorAll(".karuta-stage, .mat-screen")) if (box.scrollTop + box.scrollLeft > 0) found.push(`${box.className} has slid`);
    const sheet = document.querySelector<HTMLElement>(".reading-sheet");
    if (sheet) {
      const upright = sheet.dataset.upright === "true";
      if (upright ? sheet.scrollHeight > sheet.clientHeight + 1 : sheet.scrollWidth > sheet.clientWidth + 1) found.push("the text is cut across");
      const line = parseFloat(getComputedStyle(sheet).fontSize);
      if (line < 18) found.push(`the text is set at ${line}px`);
      if ((upright ? sheet.clientHeight : sheet.clientWidth) < line * 11) found.push("a line holds under eleven characters");
    }
    for (const fixed of document.querySelectorAll(".reading-ja, .story-about, .story-list a, .reader-card")) {
      if (fixed.scrollHeight > fixed.clientHeight + 2 || fixed.scrollWidth > fixed.clientWidth + 2) found.push(`cut: ${fixed.className} ${fixed.textContent}`);
    }
    for (const card of document.querySelectorAll(".story-cards .grab-card")) if (card.getBoundingClientRect().width < 24) found.push(`the card ${card.textContent} is not to be seen`);
    const top = document.querySelector(".table-body, .sheet-place > *")!.getBoundingClientRect();
    if (top.top < bar.bottom - 1 && top.left < bar.right) found.push("the bar covers the screen");
    const panel = document.querySelector(".mat-panel")?.getBoundingClientRect();
    if (panel && panel.bottom > innerHeight + 1) found.push("the panel is off the screen");
    if (rail && rail.bottom > innerHeight + 1) found.push("the rail is off the screen");
    for (const target of document.querySelectorAll(".karuta-main :is(a, button, select, .btn)")) {
      if (target.closest(".app-footer, .attribution")) continue;
      const { width, height } = target.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`${target.textContent} is ${Math.round(width)}x${Math.round(height)}`);
    }
    return found;
  });
};

const SHOTS = process.env.READING_SHOTS;

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    const check = async (page: Page, step: string) => {
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${step}-${viewport.width}.jpg`, type: "jpeg", quality: 85 });
      expect.soft(await problems(page), step).toEqual([]);
    };

    test("the stories fit, with Read on screen", async ({ page }) => {
      await open(page, "/reading");
      await expect(page.getByRole("link", { name: "Read", exact: true })).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Read, 2 waiting" })).toHaveAttribute("aria-current", "page");
      await check(page, "1-list");
      await page.getByRole("link", { name: "Practice Texts" }).click();
      await expect(page.getByText("旅行のメモ")).toBeAttached();
      await check(page, "2-practice");
    });

    test("a text reads upright to its end, and every part of it can be tapped", async ({ page }) => {
      const sent = await open(page, `/reading/texts/${TEXT}`);
      const sheet = page.getByRole("region", { name: TITLE });
      await expect(sheet).toHaveAttribute("data-upright", "true");
      await check(page, "3-text");

      const card = page.getByRole("region", { name: "Grammar Point" });
      await page.getByRole("button", { name: PATTERNS[3]!, exact: true }).last().click();
      await expect(card.getByText("Nothing is more")).toBeVisible();
      await expect(sheet.locator('[aria-expanded="true"]')).toBeInViewport({ ratio: 1 });
      for (const name of ["Understood", "Not understood"]) await expect(card.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
      await expect(card.getByRole("link", { name: "Learn now" })).toBeInViewport({ ratio: 1 });
      await card.getByRole("button", { name: "Understood", exact: true }).click();
      await expect(sheet.locator('[data-mark="understood"]')).toHaveCount(1);
      await check(page, "4-card");
      await page.keyboard.press("Escape");
      await expect(card).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(TEXT));

      await sheet.getByRole("button", { name: "雨" }).first().click();
      await expect(page.getByRole("region", { name: "Word", exact: true }).getByText("rainy weather")).toBeInViewport({ ratio: 1 });
      await check(page, "5-word");
      await page.getByRole("button", { name: "Close" }).click();
      await page.getByRole("button", { name: "Words", exact: true }).click();
      await check(page, "6-words");

      expect(sent.some(({ path }) => path.endsWith("/read"))).toBe(false);
      await sheet.evaluate((el) => (el.scrollLeft = -el.scrollWidth));
      await expect(page.getByRole("link", { name: "Next Unread" })).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("link", { name: "Back to Today" })).toBeInViewport({ ratio: 1 });
      await check(page, "7-end");
      expect(sent.filter(({ path }) => path.endsWith("/read"))).toHaveLength(1);
    });

    test("a text turned sideways keeps its place and stays so", async ({ page }) => {
      await open(page, `/reading/texts/${TEXT}`);
      const sheet = page.getByRole("region", { name: TITLE });
      await sheet.evaluate((el) => (el.scrollLeft = -(el.scrollWidth - el.clientWidth) / 2));
      await page.getByRole("button", { name: "Upright" }).click();
      await expect(sheet).toHaveAttribute("data-upright", "false");
      const share = await sheet.evaluate((el) => el.scrollTop / (el.scrollHeight - el.clientHeight));
      expect(share).toBeGreaterThan(0.4);
      expect(share).toBeLessThan(0.6);
      await check(page, "8-sideways");
      await page.reload();
      await expect(sheet).toHaveAttribute("data-upright", "false");
    });
  });
}
