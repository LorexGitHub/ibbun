import { expect, test, type Page } from "@playwright/test";

const TEXT = "00000000-0000-7000-8000-000000000301";
const PASSAGE = "00000000-0000-7000-8000-000000000302";
const SENTENCE = "00000000-0000-7000-8000-000000000303";
const WORD = "00000000-0000-7000-8000-000000000304";
const POINT = "00000000-0000-7000-8000-000000000305";
const WATER = "00000000-0000-7000-8000-000000000308";

const view = (confidence: "high" | "medium" | "low" | null) => ({
  batchTextId: TEXT,
  confidence,
  marks: [],
  passageId: PASSAGE,
  title: "朝ごはん",
  episode: { level: "N5", number: 1 },
  cards: [{ id: POINT, pattern: "を食べる" }],
  credits: [],
  sentences: [
    {
      id: SENTENCE,
      runs: [
        { text: "パン", reading: null, wordId: null, grammar: null, story: null },
        { text: "を", reading: null, wordId: null, grammar: { id: POINT, kind: "batch", occurrence: 0 }, story: null },
        { text: "食べる", reading: "たべる", wordId: WORD, grammar: { id: POINT, kind: "batch", occurrence: 0 }, story: null },
      ],
    },
    {
      id: "00000000-0000-7000-8000-000000000306",
      runs: [
        { text: "パン", reading: null, wordId: null, grammar: null, story: null },
        { text: "を", reading: null, wordId: null, grammar: { id: POINT, kind: "batch", occurrence: 1 }, story: null },
        { text: "見る", reading: "みる", wordId: null, grammar: { id: POINT, kind: "batch", occurrence: 1 }, story: null },
      ],
    },
    {
      id: "00000000-0000-7000-8000-000000000307",
      runs: [{ text: "水", reading: "みず", wordId: WATER, grammar: null, story: null }],
    },
  ],
});

const lookups = {
  word: { kind: "word", label: "水", reading: "みず", meanings: ["water"], level: "N5" },
  grammar_point: { kind: "grammar_point", id: POINT, pattern: "〜を食べる", meaning: "eating something", formation: [], met: true },
};

const serve = async (page: Page, confidence: "high" | "medium" | "low" | null) => {
  const marks: unknown[] = [];
  await page.route("**/api/reading/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/reading", "");
    if (path === `/batch-texts/${TEXT}` && request.method() === "GET") return route.fulfill({ json: view(confidence) });
    if (path === `/batch-texts/${TEXT}/read`) return route.fulfill({ json: { next: null } });
    if (path === `/batch-texts/${TEXT}/marks`) {
      marks.push(request.postDataJSON());
      return route.fulfill({ json: request.postDataJSON() });
    }
    if (path === "/lookups") return route.fulfill({ json: lookups[request.postDataJSON().kind as keyof typeof lookups] });
    return route.fallback();
  });
  return marks;
};

const CONFIDENCES = [
  ["high", "確認済み"],
  ["medium", "修正済み"],
  ["low", "要注意"],
] as const;

for (const [confidence, label] of CONFIDENCES) {
  test(`a ${confidence} Confidence text carries the mark ${label}`, async ({ page }) => {
    await serve(page, confidence);
    await page.goto(`/reading/texts/${TEXT}`);
    const mark = page.locator("[data-confidence]");
    await expect(mark).toHaveAttribute("data-confidence", confidence);
    await expect(mark.getByText(label)).toBeVisible();
  });
}

test("a text with no Confidence shows no mark", async ({ page }) => {
  await serve(page, null);
  await page.goto(`/reading/texts/${TEXT}`);
  await expect(page.getByRole("heading", { level: 1, name: "朝ごはん" })).toBeVisible();
  await expect(page.locator("[data-confidence]")).toHaveCount(0);
});

test("a Learner saves a ✓ and a ✗ on two occurrences of a Grammar Point", async ({ page }) => {
  const marks = await serve(page, "high");
  await page.goto(`/reading/texts/${TEXT}`);
  const hits = page.locator('[data-grammar="batch"]');
  await expect(hits).toHaveCount(2);
  const card = page.getByRole("region", { name: "Grammar Point" });

  await hits.nth(0).click();
  await expect(card.getByText("eating something")).toBeVisible();
  await card.getByRole("button", { name: "Understood", exact: true }).click();
  await expect(hits.nth(0)).toHaveAttribute("data-mark", "understood");
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(TEXT));

  await hits.nth(1).click();
  await card.getByRole("button", { name: "Not understood", exact: true }).click();
  await expect(hits.nth(1)).toHaveAttribute("data-mark", "not_understood");
  await expect(hits.nth(0)).toHaveAttribute("data-mark", "understood");
  expect(marks).toEqual([
    { grammarPointId: POINT, occurrence: 0, mark: "understood" },
    { grammarPointId: POINT, occurrence: 1, mark: "not_understood" },
  ]);
});

test("a Word opens with the keyboard, and Escape closes it before it leaves the text", async ({ page }) => {
  await serve(page, "high");
  await page.goto(`/reading/texts/${TEXT}`);
  const word = page.getByRole("button", { name: /水/ });
  await word.focus();
  await page.keyboard.press("Enter");
  const card = page.getByRole("region", { name: "Word", exact: true });
  await expect(card).toContainText("みず");
  await expect(card).toContainText("water");
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(word).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(new RegExp(TEXT));
});
