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
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [TEXT, NEXT, PASSAGE, WORD] = [ID(1), ID(2), ID(3), ID(4)] as const;
const PATTERNS = ["より", "ながら", "てもいいですか", "といったらありはしない", "たい", "に限ったことではない"];
const cards = PATTERNS.map((pattern, i) => ({ id: ID(10 + i), pattern }));

const plain = (text: string, reading: string | null = null) => ({ text, reading, wordId: null, grammar: null, story: null });
const word = (text: string, reading: string) => ({ text, reading, wordId: WORD, grammar: null, story: null });
const seen = new Map<number, number>();
const point = (n: number, text: string, kind: "batch" | "earlier" = "batch") => {
  const occurrence = seen.get(n) ?? 0;
  seen.set(n, occurrence + 1);
  return { text, reading: null, wordId: null, grammar: { id: ID(10 + n), kind, occurrence }, story: null };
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
  batchTextId: TEXT, confidence: "medium", marks: [{ grammarPointId: ID(10), occurrence: 0, mark: "not_understood" }, { grammarPointId: ID(11), occurrence: 0, mark: "understood" }], passageId: PASSAGE, title: TITLE, episode: { level: "N5", number: 4 },
  cards: cards.slice(0, 5), credits: [{ text: "Tatoeba", href: "https://tatoeba.org" }], sentences: LINES.map((runs, i) => ({ id: ID(100 + i), runs })),
};
const lookups = {
  word: { kind: "word", label: "雨", reading: "あめ", meanings: ["rain", "rainy weather", "the suit of rain in hanafuda"], level: "N5" },
  grammar_point: { kind: "grammar_point", id: cards[3]!.id, pattern: "〜といったらありはしない", meaning: "Nothing is more ... than this; there is no way to say how ... it is.", formation: ["い-Adjective + といったらありはしない", "Noun + といったらありはしない"], met: false },
};
const OPENING = "雨が降りそうだったので、たろうは駅前の小さな喫茶店に入って、しばらく本を読みました。家より静かで、本を読みながらコーヒーを飲む人が何人もいました。";
const story = (episode: number, title: string, level: string, read = true) => ({ id: ID(200 + episode), episode, title, at: "2026-12-20T10:00:00Z", level, opening: OPENING, read });
const lists = {
  stories: "on",
  samples: [],
  texts: [
    story(1, "はじめての図書館で会った人", "N5"),
    story(2, "駅のホームで", "N5"),
    story(3, "夏休みの計画", "N5"),
    { ...story(4, TITLE, "N5", false), id: TEXT },
    { ...story(5, "友だちの誕生日", "N5", false), id: NEXT },
    story(6, "旅", "unlevelled"),
  ],
};

const open = async (page: Page, path: string, look = { palette: "tatami", mode: "light" }, more = 0) => {
  const shelf = { ...lists, texts: [...lists.texts, ...Array.from({ length: more }, (_, i) => story(7 + i, "夏休みの計画", "N5", false))] };
  await page.addInitScript((theme) => localStorage.setItem("ibbun.theme", JSON.stringify(theme)), look);
  const sent: { path: string; body: unknown }[] = [];
  await page.route("**/api/reading/**", (route) => {
    const request = route.request();
    const at = new URL(request.url()).pathname.replace("/api/reading", "");
    if (request.method() === "POST") sent.push({ path: at, body: request.postDataJSON() });
    if (at === "/episodes") return route.fulfill({ json: shelf });
    if (at === `/batch-texts/${TEXT}`) return route.fulfill({ json: text });
    if (at === `/batch-texts/${TEXT}/read`) return route.fulfill({ json: { next: NEXT } });
    if (at === `/batch-texts/${TEXT}/marks`) return route.fulfill({ json: request.postDataJSON() });
    if (at === "/lookups") return route.fulfill({ json: request.postDataJSON().kind === "word" ? lookups.word : lookups.grammar_point });
    if (at === "/practice/options") return route.fulfill({ json: { clearedLevels: ["N5"], remaining: 4 } });
    if (at === "/practice/texts") return route.fulfill({ json: { texts: [{ id: ID(300), level: "N5", passageType: "email", length: "short", topic: null, at: "2026-12-20T10:00:00Z", title: "旅行のメモ" }] } });
    return route.fulfill({ status: 404, json: { message: "no such text" } });
  });
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-palette", look.palette);
  await expect(page.locator("html")).toHaveAttribute("data-mode", look.mode);
  return sent;
};

const problems = async (page: Page) => {
  await page.waitForTimeout(600);
  return page.evaluate(() => {
    const found: string[] = [];
    const bar = document.querySelector(".karuta-bar")!.getBoundingClientRect();
    const rail = document.querySelector(".rail")?.getBoundingClientRect();
    for (const box of document.querySelectorAll(".karuta, .karuta-stage, .table-body, .sheet-aside, .sheet-panel")) if (box.scrollWidth > box.clientWidth + 1) found.push(`${box.className} scrolls sideways`);
    for (const box of document.querySelectorAll(".karuta-stage, .mat-screen")) if (box.scrollTop + box.scrollLeft > 0) found.push(`${box.className} has slid`);
    const sheet = document.querySelector<HTMLElement>(".reading-sheet");
    if (sheet) {
      const upright = sheet.dataset.upright === "true";
      if (upright ? sheet.scrollHeight > sheet.clientHeight + 1 : sheet.scrollWidth > sheet.clientWidth + 1) found.push("the text is cut across");
      const line = parseFloat(getComputedStyle(sheet).fontSize);
      if (line < 18) found.push(`the text is set at ${line}px`);
      if ((upright ? sheet.clientHeight : sheet.clientWidth) < line * 11) found.push("a line holds under eleven characters");
    }
    for (const fixed of document.querySelectorAll(".reading-ja, .story-preview, .story-list button, .grab-card, .reader-found, .reader-word")) {
      if (fixed.scrollHeight > fixed.clientHeight + 2 || fixed.scrollWidth > fixed.clientWidth + 2) found.push(`cut: ${fixed.className} ${fixed.textContent}`);
    }
    const title = document.querySelector(".session-title:not(:empty)");
    if (title && (title.scrollWidth > title.clientWidth + 1 || title.getBoundingClientRect().bottom > bar.bottom + 1)) found.push(`the title is cut: ${title.textContent}`);
    for (const box of document.querySelectorAll<HTMLElement>("main *")) {
      const { overflowX, overflowY, borderLeftWidth, borderRightWidth } = getComputedStyle(box);
      const scrolls = [overflowX, overflowY].some((o) => o === "auto" || o === "scroll");
      if (scrolls && box.offsetWidth - box.clientWidth > parseFloat(borderLeftWidth) + parseFloat(borderRightWidth) + 1) found.push(`${box.className} shows a scrollbar`);
    }
    const top = document.querySelector(".table-body, .sheet-place > *")!.getBoundingClientRect();
    if (top.top < bar.bottom - 1 && top.left < bar.right) found.push("the bar covers the screen");
    const panel = document.querySelector(".mat-panel")?.getBoundingClientRect();
    if (panel && panel.bottom > innerHeight + 1) found.push("the panel is off the screen");
    if (rail && rail.bottom > innerHeight + 1) found.push("the rail is off the screen");
    for (const target of document.querySelectorAll(".karuta-main :is(a, button, select, .btn)")) {
      if (target.closest(".attribution")) continue;
      const { width, height } = target.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`${target.textContent} is ${Math.round(width)}x${Math.round(height)}`);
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
      if (!own || !el.checkVisibility()) continue;
      const [a, b] = [light(rgb(getComputedStyle(el).color)), light(under(el))].sort((x, y) => y - x);
      const ratio = (a! + 0.05) / (b! + 0.05);
      if (ratio < 4.5) found.push(`${el.textContent!.slice(0, 30)}: ${ratio.toFixed(2)}`);
    }
    return found;
  });

const moving = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && Number(a.effect!.getComputedTiming().duration) > 10).map((a) => (a.effect as KeyframeEffect).target!.className));

const SHOTS = process.env.READING_SHOTS;

type Check = (step: string) => Promise<void>;

const stories = async (page: Page, check: Check) => {
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Read, 2 waiting" })).toHaveAttribute("aria-current", "page");
  const opens = page.getByRole("link", { name: "Read the story" });
  await expect(opens).toHaveAttribute("href", `/reading/texts/${TEXT}`);
  await check("1-list");
  await page.getByRole("button", { name: "友だちの誕生日" }).click();
  await expect(opens).toHaveAttribute("href", `/reading/texts/${NEXT}`);
  await expect(opens).toBeInViewport({ ratio: 1 });
  await page.getByText("Read 4", { exact: true }).click();
  await expect(page.getByRole("button", { name: "駅のホームで" })).toBeAttached();
  await check("1-read");
  await page.getByRole("link", { name: "Practice Texts" }).click();
  await expect(page.getByText("旅行のメモ")).toBeAttached();
  await check("2-practice");
};

const reading = async (page: Page, check: Check) => {
  const done = page.getByRole("button", { name: "Done", exact: true });
  const sheet = page.getByRole("region", { name: TITLE });
  await expect(sheet).toHaveAttribute("data-upright", "true");
  await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeInViewport({ ratio: 1 });
  for (const name of ["Furigana", "Set upright"]) await expect(page.getByRole("switch", { name })).toBeAttached();
  await expect(done).toBeInViewport({ ratio: 1 });
  await check("3-text");

  const card = page.getByRole("region", { name: "Grammar Point" });
  await sheet.getByRole("button", { name: PATTERNS[3]!, exact: true }).last().click();
  await expect(card.getByText("Nothing is more")).toBeVisible();
  await expect(sheet.locator('[aria-expanded="true"]')).toBeInViewport({ ratio: 1 });
  await card.getByRole("button", { name: "Understood", exact: true }).click();
  await expect(sheet.locator('[data-mark="understood"]')).toHaveCount(2);
  await expect(card.getByRole("link", { name: "Learn now" })).toBeVisible();
  await expect(done).toBeInViewport({ ratio: 1 });
  await check("4-card");
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);

  await sheet.getByRole("button", { name: "雨" }).first().click();
  await expect(page.getByRole("region", { name: "Word", exact: true }).getByText("rainy weather")).toBeInViewport({ ratio: 1 });
  await check("5-word");
  await page.getByRole("button", { name: "Back to the cards" }).click();
  await page.getByRole("button", { name: "Words in this text" }).click();
  await check("6-words");
  await page.getByRole("button", { name: "Back to the cards" }).click();
};

test.describe.configure({ timeout: 90_000 });

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    const checkOn = (page: Page) => async (step: string) => {
      const found = await problems(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${step}-${viewport.width}.jpg`, type: "jpeg", quality: 85 });
      expect.soft(found, step).toEqual([]);
    };

    test("the stories fit, and the selected one is previewed", async ({ page }) => {
      await open(page, "/reading");
      await stories(page, checkOn(page));
    });

    test("scrolled stories fade out under the bar, and the preview beside them does not", async ({ page }) => {
      await open(page, "/reading", undefined, 24);
      const preview = page.getByRole("region", { name: "Preview" });
      await expect(preview).toBeVisible();
      const body = page.locator(".table-body");
      const edge = (await body.boundingBox())!.y;
      const card = page.locator(".story-list .reading-card").first();
      const { x, y } = (await card.boundingBox())!;
      const pixel = async (at: number) => (await page.screenshot({ clip: { x: x + 40, y: at, width: 1, height: 1 }, animations: "disabled" })).toString("base64");
      const shade = async (at: number) =>
        page.evaluate(async (png) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
          const canvas = new OffscreenCanvas(1, 1).getContext("2d")!;
          canvas.drawImage(image, 0, 0);
          return [...canvas.getImageData(0, 0, 1, 1).data];
        }, await pixel(at));
      const apart = (a: number[], b: number[]) => Math.max(...a.map((c, i) => Math.abs(c - b[i]!)));
      const bare = await shade(edge + 1);
      await body.evaluate((el, top) => void (el.scrollTop = top), y - edge + 60);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/9-scrolled-${viewport.width}.jpg`, type: "jpeg", quality: 90 });
      const whole = apart(await shade(edge + 40), bare);
      expect(whole).toBeGreaterThan(40);
      expect(apart(await shade(edge + 1), bare)).toBeLessThan(whole / 2);
      const faded = await body.evaluate((el) => parseFloat(getComputedStyle(el).paddingTop));
      if (await preview.evaluate((el) => getComputedStyle(el).position === "sticky")) expect((await preview.boundingBox())!.y).toBeGreaterThanOrEqual(edge + faded - 1);
    });

    test("a text reads upright, every part of it can be tapped, and one Done ends it", async ({ page }) => {
      const sent = await open(page, `/reading/texts/${TEXT}`);
      const check = checkOn(page);
      await reading(page, check);
      await page.getByRole("region", { name: TITLE }).evaluate((el) => (el.scrollLeft = -el.scrollWidth));
      await check("7-end");
      expect(sent.filter(({ path }) => path.endsWith("/read"))).toEqual([]);
      await page.getByRole("button", { name: "Done", exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Stories written from your cards" })).toBeVisible();
      expect(sent.filter(({ path }) => path.endsWith("/read"))).toHaveLength(1);
    });

    test("a text turned sideways keeps its place and stays so", async ({ page }) => {
      await open(page, `/reading/texts/${TEXT}`);
      const sheet = page.getByRole("region", { name: TITLE });
      await sheet.evaluate((el) => (el.scrollLeft = -(el.scrollWidth - el.clientWidth) / 2));
      await page.getByRole("switch", { name: "Set upright" }).click();
      await expect(sheet).toHaveAttribute("data-upright", "false");
      const share = await sheet.evaluate((el) => el.scrollTop / (el.scrollHeight - el.clientHeight));
      expect(share).toBeGreaterThan(0.4);
      expect(share).toBeLessThan(0.6);
      await checkOn(page)("8-sideways");
      await page.reload();
      await expect(sheet).toHaveAttribute("data-upright", "false");
    });
  });
}

for (const look of LOOKS) {
  test(`every text of the stories is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    const check = async (step: string) => {
      await page.waitForTimeout(600);
      expect.soft(await faint(page), step).toEqual([]);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${step}-${look.palette}-${look.mode}.jpg`, type: "jpeg", quality: 85 });
    };
    await open(page, "/reading", look);
    await stories(page, check);
    await page.goto(`/reading/texts/${TEXT}`);
    await reading(page, check);
  });
}

test("nothing moves in the stories under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const check = async (step: string) => expect(await moving(page), step).toEqual([]);
  await open(page, "/reading");
  await stories(page, check);
  await page.goto(`/reading/texts/${TEXT}`);
  await reading(page, check);
});
