// PROTOTYPE. What the Learner does in each take.
const DESK = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 780 };
const FRESH = ["ながら", "てしまう", "かもしれない"];

const today = async ({ page, hold, mark, click, button, go, api }) => {
  const due = await api("/api/reviews/due");
  const key = (texts) => texts.map((t) => t.replace(/\s/g, "")).sort().join(" ");
  const right = async () => {
    const laid = key(await page.locator(".laid-card").allInnerTexts());
    const prompt = due.reviews.find(({ cards }) => key(cards.map((c) => c.pattern)) === laid);
    return button(prompt.cards.find((c) => c.studyItemId === prompt.studyItemId).pattern);
  };
  await go("/");
  await page.locator(".laid-card").first().waitFor();
  await hold(2500);
  mark("today");
  await hold(1500);
  for (const n of [1, 2, 3]) {
    await click(await right(), `take${n}`, 2200);
    if (n < 3) await click(button("Next"), `next${n}`, 1300);
  }
};

const later = async ({ page, hold, mark, click, button, go, api }) => {
  const { reviews } = await api("/api/reviews/due");
  console.log(reviews.map((r) => `${r.answer} ${r.sentence.before}[${r.sentence.target}]${r.sentence.after} ${r.translationEn}`).join("\n"));
  await go("/");
  const field = page.getByLabel("Answer");
  await field.waitFor();
  await hold(2500);
  mark("later");
  await hold(1200);
  const romaji = { ながら: "nagara", てしまっ: "teshimaltu", でしまっ: "deshimaltu", てしまい: "teshimai", かもしれない: "kamoshirenai", かもしれません: "kamoshiremasen" };
  for (const [i, { sentence }] of reviews.entries()) {
    await click(field, `field-${i + 1}`, 300);
    mark(`typing-${i + 1}`);
    await page.keyboard.type(romaji[sentence.target], { delay: 130 });
    await hold(500);
    await click(button("Check", false), `check-${i + 1}`, 2500);
    await click(button("Next", false), `next-${i + 1}`, 1500);
  }
};

const learn = async ({ page, hold, mark, click, note, button, go, api, worker }) => {
  const { items } = await api("/api/learn/batch");
  if (items.map((i) => i.lesson.pattern).join() !== FRESH.join()) throw new Error("wrong batch");
  await go("/learn");
  await button("Start", false).waitFor();
  await hold(2000);
  mark("learn");
  worker("STOP");
  await click(button("Start", false), "start", 1800);
  for (const [i, pattern] of FRESH.entries()) {
    mark(`card-${i + 1}`);
    await hold(700);
    await click(button("Turn it over", false), `turn-${i + 1}`, 2600);
    await note(page.locator(".lesson-turn"), `back-${i + 1}`);
    await note(page.locator(".lesson-sentences > *").first(), `sentence-${i + 1}`);
    if (i < 2) await click(button("Next card", false), `next-card-${i + 1}`, 900);
    else await click(page.locator("main button").filter({ hasText: /take/i }).first(), "to-quiz", 1300);
  }
  for (let i = 1; i <= 3; i++) {
    await page.locator(".quiz").waitFor();
    mark(`quiz-${i}`);
    const text = (await page.locator(".quiz").innerText()).replace(/\s/g, "");
    const item = items.find(({ prompt: { sentence } }) => text.includes(sentence.before.replace(/\s/g, "")) && text.includes(sentence.after.replace(/\s/g, "")));
    await hold(900);
    await click(page.locator(".quiz").getByRole("button", { name: item.lesson.pattern, exact: true }).first(), `quiz-take-${i}`, 2200);
    await click(button("Next"), `quiz-next-${i}`, i === 3 ? 0 : 900);
  }
  await page.getByText("Writing it with your new cards").waitFor();
  mark("writing");
  await hold(1500);
  worker("CONT");
  await page.locator('[aria-current="step"]', { hasText: "Checking it" }).waitFor({ timeout: 280_000 });
  mark("checking");
  await page.locator(".story-text").waitFor({ timeout: 280_000 });
  mark("ready");
  await hold(6000);
  mark("story");
  const seen = new Set();
  for (const card of await page.locator('.story-text [data-highlight="card"]').all()) {
    const text = (await card.innerText()).replace(/\s/g, "");
    if (seen.has(text)) continue;
    seen.add(text);
    if (!(await card.isVisible())) continue;
    await click(card, `story-card:${text}`, 2300);
  }
  await click(button("Done"), "done", 2500);
  mark("tally");
  await hold(1500);
};

const read = async ({ page, hold, mark, click, button, go }) => {
  await go("/reading");
  await page.locator("a[href^='/reading/texts/']").first().waitFor();
  await hold(2500);
  mark("list");
  await hold(1200);
  await click(page.locator("a[href^='/reading/texts/']").first(), "open", 0);
  await page.locator(".reader-text").waitFor();
  await hold(2500);
  mark("reader");
  await hold(1500);
  for (const text of ["海", "電車", "切符"]) {
    const word = page.locator(".reader-text [role=button]:not([data-grammar])", { hasText: text }).first();
    if (await word.count()) await click(word, `word:${text}`, 5000);
  }
  const seen = new Set();
  for (const point of await page.locator(".reader-text [role=button][data-grammar]").all()) {
    const text = (await point.innerText()).replace(/\s/g, "");
    if (seen.has(text)) continue;
    seen.add(text);
    await click(point, `grammar:${text}`, 4500);
    const yes = page.getByRole("button", { name: "Understood", exact: true });
    if (await yes.isVisible()) await click(yes, `understood:${text}`, 1200);
  }
  await click(button("Back to the cards"), "back", 1500);
  const furigana = page.getByRole("switch", { name: "Furigana" });
  if (await furigana.isVisible()) {
    await click(furigana, "furigana-off", 1500);
    await click(furigana, "furigana-on", 1500);
  }
};

const cards = async ({ page, hold, mark, click, go }) => {
  await go("/browse?level=N5");
  await page.getByText(/Grammar Points? at/).waitFor();
  await hold(2500);
  mark("cards");
  await hold(1200);
  for (const level of ["N4", "N3", "N2", "N1"]) {
    await click(page.getByRole("tab", { name: level, exact: true }), level, 0);
    await page.getByText(new RegExp(`Grammar Points? at ${level}`)).waitFor();
    mark(`${level}-shown`);
    await hold(1600);
  }
  await click(page.getByRole("link", { name: "Your way up" }), "way", 0);
  await page.getByText(/cards Known/).first().waitFor();
  mark("way-shown");
  await hold(3000);
  await hold(2500);
};

const practice = async ({ page, hold, mark, click, button, go }) => {
  await go("/reading/practice");
  await button("Generate").waitFor();
  await hold(2500);
  mark("form");
  await hold(800);
  for (const [i, [label, value]] of [["Level", "N4"], ["Passage type", "diary"], ["Length", "short"], ["Topic", "食事"]].entries()) {
    const field = page.locator("form select").nth(i);
    await click(field, `pick:${label}`, 100, false);
    await field.selectOption(value);
    mark(`picked:${label}`);
    await hold(500);
  }
  await click(button("Generate"), "generate", 300);
  mark("generating");
  await page.locator(".reader-text").waitFor({ timeout: 285_000 });
  mark("text");
  await hold(5000);
};

const shelf = async ({ page, hold, mark, click, go }) => {
  await go("/reading");
  await page.locator("a[href^='/reading/texts/']").first().waitFor();
  await hold(3000);
  mark("shelf");
  await hold(900);
  await page.mouse.move(700, 500);
  for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 9); await hold(16); }
  await hold(1200);
  await click(page.locator("a[href^='/reading/texts/']").nth(3), "open", 0);
  await page.locator(".reader-text").waitFor();
  mark("opened");
  await hold(4000);
};

const search = async ({ page, hold, mark, click, go }) => {
  await go("/browse?level=N4");
  await page.getByText(/Grammar Points? at/).waitFor();
  await hold(2500);
  mark("cards");
  await click(page.getByPlaceholder("Pattern or meaning"), "search", 200);
  mark("typing");
  await page.keyboard.type("while", { delay: 140 });
  await hold(2500);
  mark("found");
  await hold(500);
  await click(page.locator("main a[href*='/browse/items/']").first(), "item", 0);
  await page.getByText("Sentences with this card").waitFor();
  await hold(1500);
  mark("item-shown");
  await page.mouse.move(700, 500);
  await hold(1200);
  for (let i = 0; i < 50; i++) { await page.mouse.wheel(0, 8); await hold(16); }
  await hold(1500);
};

const menu = async ({ page, hold, mark, click, go }) => {
  await go("/reading");
  await page.locator("a[href^='/reading/texts/']").first().waitFor();
  await hold(2500);
  mark("menu");
  await click(page.getByText("Where to?").first(), "menu-open", 1300);
  mark("menu-typing");
  await page.keyboard.type("cram", { delay: 130 });
  await hold(900);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Cram" }).waitFor();
  await hold(4000);
  mark("cram");
  const buttons = page.locator(".cram-pick");
  for (const i of [1, 3, 5, 6]) await click(buttons.nth(i), `cram-${i}`, 100);
  await click(page.getByRole("button", { name: /Practi[sc]e/ }).last(), "cram-start", 0);
  await page.locator(".laid-card, .mat-screen").first().waitFor();
  await hold(3000);
  mark("cram-run");
  await hold(2500);
};

const placement = async ({ page, hold, mark, click, go }) => {
  await go("/placement?level=N2");

  const buttons = page.locator(".pick");
  await buttons.first().waitFor();
  await hold(1500);
  mark("placement");
  for (const i of [0, 1, 2, 4, 7]) await click(buttons.nth(i), `known-${i}`, 60);
  await hold(1200);
  await click(page.getByRole("button", { name: /Mark as Known/ }).last(), "mark-known", 2500);
};

export const TAKES = {
  practice: { size: DESK, play: practice },
  shelf: { size: DESK, play: shelf },
  search: { size: DESK, play: search },
  menu: { size: DESK, play: menu },
  placement: { size: DESK, play: placement },
  today: { size: DESK, play: today },
  learn: { size: DESK, play: learn },
  read: { size: DESK, play: read },
  cards: { size: DESK, play: cards },
  "phone-learn": { size: PHONE, play: learn },
  "phone-read": { size: PHONE, play: read },
  "phone-later": { size: PHONE, play: later },
};
