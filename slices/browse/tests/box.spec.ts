import { expect, test, type Page } from "@playwright/test";

const SIZES = [
  { width: 360, height: 560 },
  { width: 390, height: 664 },
  { width: 430, height: 800 },
  { width: 780, height: 340 },
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
  { width: 1280, height: 800 },
];

const LOOKS = ["tatami", "indigo", "felt", "snow"].flatMap((palette) => ["light", "dark"].map((mode) => ({ palette, mode })));

const PATTERNS = ["より", "ながら", "てもいいですか", "といったらありはしない", "たい", "てください", "ています", "に限ったことではない", "は", "が", "ので", "から", "まで", "だけ", "しか", "ば"];
const HELD = ["learning", "relearning", "young", "young", "mature", "mature", "mature", "young"];
const id = (n: number) => `00000000-0000-7000-8000-0000000000${String(n).padStart(2, "0")}`;
const tiles = PATTERNS.map((pattern, n) => ({
  id: id(n), type: "grammar_point", level: "N5", label: `〜${pattern}`, pattern, reading: null,
  meaning: n % 2 ? "while doing" : "expresses the idea in a line about as long as they get in the data",
  mastery: HELD[n] ?? "new",
}));

const page3 = {
  id: id(3), level: "N5", locked: false, introduced: true, mastery: "young", credits: [],
  detail: {
    title: `〜${PATTERNS[3]}`, pattern: PATTERNS[3], forms: [{ text: "といったらありはしない", register: "polite" }, { text: "といったらありゃしない", register: "casual" }],
    formation: ["Noun + といったらありはしない", "Adjective + といったらありはしない"], register: "neutral", meaning: "nothing is as … as this; extremely", japaneseExplanation: "程度がとても高いことを強く言うときに使います。", notes: null,
  },
  examples: [0, 1].map((n) => ({
    id: id(40 + n), text: "駅から遠いアパートは、駅に近いアパートより家賃がずっと安いので、学生に人気があります。",
    translation: "Apartments far from the station are popular with students because the rent is much lower than for ones close to it.", credits: [],
  })),
  related: [{ summary: { id: id(5), type: "grammar_point", level: "N5", label: "〜てください", reading: null, meaning: "please do", }, note: "a softer way to say it" }],
};

const met = ["駅の猫", "雨の日の駅前と小さな喫茶店", "はじめての図書館で会った人"].map((title, n) => ({ id: id(60 + n), episode: n + 1, title, at: "2026-12-20T10:00:00Z", level: "N5" }));

const open = async (page: Page, path: string, look = { palette: "tatami", mode: "light" }) => {
  await page.route("**/api/browse/levels/*", (route) => route.fulfill({ json: { level: "N5", items: tiles } }));
  await page.route("**/api/browse/items/*", (route) => route.fulfill({ json: page3 }));
  await page.route("**/api/reading/met/*", (route) => route.fulfill({ json: { texts: met } }));
  await page.addInitScript((theme) => localStorage.setItem("ibbun.theme", JSON.stringify(theme)), look);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-palette", look.palette);
  await expect(page.locator("html")).toHaveAttribute("data-mode", look.mode);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(700);
};

const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const bar = document.querySelector(".karuta-bar")!.getBoundingClientRect();
    for (const box of document.querySelectorAll(".karuta, .karuta-stage, .table-body, .box-cards")) if (box.scrollWidth > box.clientWidth + 1) found.push(`${box.className} scrolls sideways`);
    for (const text of document.querySelectorAll(".grab-card, .reading-ja, .shelf .held-text, .item-about, .met-texts a, .box-part h2")) {
      if (text.scrollWidth > text.clientWidth + 2) found.push(`cut across: ${text.textContent}`);
    }
    for (const card of document.querySelectorAll(".grab-card")) if (card.scrollHeight > card.clientHeight + 2) found.push(`cut down: ${card.textContent}`);
    const top = document.querySelector(".table-body")!.getBoundingClientRect();
    if (top.top < bar.bottom - 1 && top.left < bar.right) found.push("the bar covers the screen");
    for (const target of document.querySelectorAll(".held, .box-levels button, .box-ways a, .item-back, .item-actions a, .item-links a, .met-texts a, .card-box .input")) {
      const { width, height } = target.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`${target.textContent || "search"} is ${Math.round(width)}x${Math.round(height)}`);
    }
    return found;
  });

const SHOTS = process.env.BROWSE_SHOTS;
const shoot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: "jpeg", quality: 85 });
};

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test("the box and a card's page fit", async ({ page }) => {
      await open(page, "/browse");
      await shoot(page, `box-${viewport.width}`);
      expect(await problems(page)).toEqual([]);
      await page.getByRole("link", { name: /^〜といったらありはしない/ }).click();
      await expect(page.getByRole("heading", { level: 1, name: "〜といったらありはしない" })).toBeVisible();
      await page.waitForTimeout(700);
      await shoot(page, `card-${viewport.width}`);
      expect(await problems(page)).toEqual([]);
      await expect(page.getByRole("link", { name: "Cram this" })).toBeInViewport({ ratio: 1 });
      const slip = page.getByRole("link", { name: "駅の猫 Episode 1, N5" });
      await slip.scrollIntoViewIfNeeded();
      await expect(slip).toHaveAttribute("href", `/reading/texts/${met[0]!.id}`);
      await shoot(page, `met-${viewport.width}`);
      await page.getByRole("link", { name: "Back to your cards" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Your cards" })).toBeVisible();
    });
  });
}

for (const look of LOOKS) {
  test(`every text on the cards screens is readable in ${look.palette} ${look.mode}`, async ({ page }) => {
    for (const path of ["/browse", `/browse/items/${id(3)}`]) {
      await open(page, path, look);
      await shoot(page, `${path === "/browse" ? "box" : "card"}-${look.palette}-${look.mode}`);
      const faint = await page.evaluate(() => {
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
        const found: string[] = [];
        for (const el of document.querySelectorAll(".table-screen *, .karuta-aside *, .app-footer *")) {
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
          if (!own || el.closest("[data-down] .pattern-front")) continue;
          const [a, b] = [light(rgb(getComputedStyle(el).color)), light(under(el))].sort((x, y) => y - x);
          const ratio = (a! + 0.05) / (b! + 0.05);
          if (ratio < 4.5) found.push(`${el.textContent!.slice(0, 30)}: ${ratio.toFixed(2)}`);
        }
        return found;
      });
      expect(faint, path).toEqual([]);
    }
  });
}
