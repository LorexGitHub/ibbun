import { describe, expect, it } from "vitest";
import {
  BLIND_SPOTS,
  checkBatchText,
  checkBlindSpots,
  checkExampleSentence,
  checkJapaneseExplanation,
  checkMatcherRule,
  checkPracticeText,
  checkReadingPassage,
  computedLevel,
  matchRule,
  parseBlindSpots,
  similarity,
  type CheckedSentence,
  type ExampleTarget,
  type KanjiFacts,
  type Level,
  type LinkedToken,
  type MatcherRule,
  type SentenceCheckConfig,
  type TextItem,
} from "../index.ts";

type Spec = [surface: string, lemma: string, pos: string, word?: [id: string, level: Level] | null, form?: string, reading?: string];

const tokens = (...specs: Spec[]): LinkedToken[] => {
  let at = 0;
  return specs.map(([surface, lemma, pos, word = null, form, reading]) => {
    const start = at;
    at += surface.length;
    return {
      surface,
      reading: reading ?? surface,
      lemma,
      partOfSpeech: pos.split(","),
      conjugationForm: form ?? null,
      start,
      end: at,
      word: word ? { id: word[0], level: word[1] } : null,
    };
  });
};

const sentence = (toks: LinkedToken[], extra: Partial<CheckedSentence> = {}): CheckedSentence => ({
  text: toks.map((t) => t.surface).join(""),
  translationEn: "A translation.",
  tokens: toks,
  grammar: [],
  ...extra,
});

const cat = (): LinkedToken[] =>
  tokens(
    ["私", "私", "代名詞", ["w-watashi", "N5"], undefined, "わたし"],
    ["は", "は", "助詞,係助詞"],
    ["猫", "猫", "名詞,普通名詞", ["w-neko", "N5"], undefined, "ねこ"],
    ["が", "が", "助詞,格助詞"],
    ["好き", "好き", "形状詞,一般", ["w-suki", "N5"], undefined, "すき"],
    ["です", "です", "助動詞", null, "終止形-一般"],
    ["。", "。", "補助記号,句点"],
  );

const config: SentenceCheckConfig = {
  lengthCaps: { N5: 12, N4: 20, N3: 30, N2: 40, N1: 50 },
  nearDuplicate: 0.8,
};

const nekoTarget: ExampleTarget = { type: "word", wordId: "w-neko", level: "N5", span: { start: 2, end: 3 } };
const checks = (report: { failures: { check: string }[] }) => report.failures.map((f) => f.check);

describe("matchRule", () => {
  it("takes the voiced で after a sound change as て, but not the で of ないで or a place", () => {
    const teKara: MatcherRule = { pattern: [{ lemma: "て", partOfSpeech: ["助詞", "接続助詞"] }, { lemma: "から" }] };
    const kara: Spec = ["から", "から", "助詞,格助詞"];
    const de: Spec = ["で", "で", "助詞,接続助詞"];
    expect(matchRule(teKara, tokens(["飲ん", "飲む", "動詞", null, "連用形-撥音便"], de, kara))).toEqual([{ start: 2, end: 5 }]);
    expect(matchRule(teKara, tokens(["泳い", "泳ぐ", "動詞", null, "連用形-イ音便"], de, kara))).toEqual([{ start: 2, end: 5 }]);
    expect(matchRule(teKara, tokens(["ない", "ない", "助動詞", null, "終止形-一般"], de, kara))).toEqual([]);
    expect(matchRule(teKara, tokens(["飲ん", "飲む", "動詞", null, "連用形-撥音便"], ["で", "で", "助詞,格助詞"], kara))).toEqual([]);
    expect(matchRule(teKara, tokens(["飲ん", "飲む", "動詞", null, "連用形-撥音便"], ["だ", "だ", "助詞,接続助詞"], kara))).toEqual([]);
    expect(matchRule({ pattern: [{ lemma: "た" }] }, tokens(["飲ん", "飲む", "動詞", null, "連用形-撥音便"], de))).toEqual([]);
    expect(matchRule(teKara, tokens(de, kara))).toEqual([]);
    expect(matchRule(teKara, tokens(["猫", "猫", "名詞"], de, kara))).toEqual([]);
  });

  const verbTe: MatcherRule = {
    pattern: [{ partOfSpeech: ["動詞"], conjugationForm: "連用形-一般" }, { lemma: "て" }, { gap: 1 }, { lemma: "いる" }],
  };
  const eating = tokens(
    ["食べ", "食べる", "動詞,一般", null, "連用形-一般"],
    ["て", "て", "助詞,接続助詞"],
    ["い", "いる", "動詞,非自立可能", null, "連用形-一般"],
    ["ます", "ます", "助動詞"],
  );

  it("matches a token sequence over lemma, part of speech and conjugation form and returns its span", () => {
    expect(matchRule(verbTe, eating)).toEqual([{ start: 0, end: 4 }]);
  });

  it("skips up to the gap's length of tokens", () => {
    const withGap = tokens(
      ["食べ", "食べる", "動詞,一般", null, "連用形-一般"],
      ["て", "て", "助詞,接続助詞"],
      ["は", "は", "助詞,係助詞"],
      ["い", "いる", "動詞,非自立可能"],
    );
    expect(matchRule(verbTe, withGap)).toEqual([{ start: 0, end: 5 }]);
    const tooFar = tokens(
      ["食べ", "食べる", "動詞,一般", null, "連用形-一般"],
      ["て", "て", "助詞"],
      ["は", "は", "助詞"],
      ["も", "も", "助詞"],
      ["い", "いる", "動詞"],
    );
    expect(matchRule(verbTe, tooFar)).toEqual([]);
  });

  it("fails on a different conjugation form, lemma or part of speech", () => {
    const wrongForm = tokens(["食べる", "食べる", "動詞,一般", null, "終止形-一般"], ["て", "て", "助詞"], ["いる", "いる", "動詞"]);
    expect(matchRule(verbTe, wrongForm)).toEqual([]);
    expect(matchRule({ pattern: [{ lemma: "て" }] }, tokens(["で", "で", "助詞"]))).toEqual([]);
    expect(matchRule({ pattern: [{ partOfSpeech: ["動詞", "一般"] }] }, tokens(["い", "いる", "動詞,非自立可能"]))).toEqual([]);
  });

  it("matches a step on the end of a token's surface or lemma", () => {
    const rule: MatcherRule = { pattern: [{ endsWith: "びる" }] };
    expect(matchRule(rule, tokens(["古び", "古びる", "動詞"]))).toEqual([{ start: 0, end: 2 }]);
    expect(matchRule({ pattern: [{ endsWith: "まみれ" }] }, tokens(["泥まみれ", "泥塗れ", "名詞"]))).toEqual([{ start: 0, end: 4 }]);
    expect(matchRule(rule, tokens(["びるだ", "びるだ", "名詞"]))).toEqual([]);
  });

  it("matches any of its alternatives, once for each place a match starts", () => {
    const start: MatcherRule = { pattern: [{ partOfSpeech: ["動詞"], conjugationForm: "連用形-一般" }, { lemma: "出す" }], or: [[{ lemma: "歌い出す" }], [{ endsWith: "い出す" }]] };
    const crying = tokens(["急", "急", "名詞"], ["泣き", "泣く", "動詞,一般", null, "連用形-一般"], ["出し", "出す", "動詞,非自立可能"], ["た", "た", "助動詞"]);
    expect(matchRule(start, crying)).toEqual([{ start: 1, end: 5 }]);
    expect(matchRule(start, tokens(["歌い出し", "歌い出す", "動詞,一般"], ["た", "た", "助動詞"]))).toEqual([{ start: 0, end: 4 }]);
    expect(matchRule(start, tokens(["を", "を", "助詞"], ["出し", "出す", "動詞,非自立可能"]))).toEqual([]);
  });

  it("returns every match and stops at the end of the tokens", () => {
    const rule: MatcherRule = { pattern: [{ lemma: "は" }, { gap: 2 }, { lemma: "が" }] };
    const toks = tokens(["は", "は", "助詞"], ["が", "が", "助詞"], ["は", "は", "助詞"]);
    expect(matchRule(rule, toks)).toEqual([{ start: 0, end: 2 }]);
  });
});

describe("Sentence checks 1–8 for an Example", () => {
  const draft = (s: CheckedSentence, reading = "わたしはねこがすきです。") => ({ sentence: s, generatorReading: reading });

  it("passes a clean N5 Example", () => {
    expect(checkExampleSentence(draft(sentence(cat())), nekoTarget, [], config)).toEqual({ failures: [], readingDisagreements: [] });
  });

  it("1: fails each content token with no JMdict Word, but not particles, proper nouns or numbers", () => {
    const toks = tokens(
      ["田中", "田中", "名詞,固有名詞", null],
      ["三", "三", "名詞,数詞", null],
      ["猫", "猫", "名詞,普通名詞", ["w-neko", "N5"]],
      ["ぴょ", "ぴょ", "感動詞", null],
      ["。", "。", "補助記号"],
    );
    const report = checkExampleSentence(draft(sentence(toks), "たなかさんねこぴょ。"), { ...nekoTarget, span: { start: 3, end: 4 } }, [], config);
    expect(report.failures).toEqual([{ check: "word-link", message: "「ぴょ」 (lemma ぴょ) links to no JMdict Word. Use a dictionary word." }]);
  });

  it("2: reports a reading disagreement without failing, ignoring katakana versus hiragana", () => {
    const s = sentence(cat());
    expect(checkExampleSentence(draft(s, "ワタシハネコガスキデス。"), nekoTarget, [], config).readingDisagreements).toEqual([]);
    const report = checkExampleSentence(draft(s, "わたくしはねこがすきです。"), nekoTarget, [], config);
    expect(report).toEqual({
      failures: [],
      readingDisagreements: [{ generator: "わたくしはねこがすきです。", sudachi: "わたしはねこがすきです。" }],
    });
  });

  it("3: fails when a linked Word or Grammar Point is above the target's level; Unlevelled ones are ignored", () => {
    const toks = cat();
    toks[4]!.word = { id: "w-suki", level: "N4" };
    expect(checks(checkExampleSentence(draft(sentence(toks)), nekoTarget, [], config))).toEqual(["level"]);
    const viaGrammar = sentence(cat(), { grammar: [{ id: "g-1", level: "N3" }] });
    expect(checkExampleSentence(draft(viaGrammar), { ...nekoTarget, level: "N4" }, [], config).failures).toEqual([
      { check: "level", message: "The text is N3, above N4. Replace the harder words or grammar." },
    ]);
    expect(computedLevel([sentence(cat(), { grammar: [{ id: "g-2", level: null }, { id: "g-3", level: "N4" }] })])).toBe("N4");
    expect(computedLevel([sentence(cat(), { grammar: [{ id: "g-3", level: "N3" }, { id: "g-2", level: null }] })])).toBe("N3");
    expect(computedLevel([sentence(tokens(["猫", "猫", "名詞", ["w", null]], ["は", "は", "助詞"]))])).toBeUndefined();
  });

  it("4: allows no Unlevelled Word below N1 and one at N1, counting each Word once", () => {
    const toks = cat();
    toks[0]!.word = { id: "w-rare", level: null };
    toks[4]!.word = { id: "w-rare", level: null };
    expect(checkExampleSentence(draft(sentence(toks)), nekoTarget, [], config).failures).toEqual([
      { check: "unlevelled", message: "1 Word(s) have no JLPT level; at most 0 allowed. Use words from the JLPT lists." },
    ]);
    const n1: ExampleTarget = { ...nekoTarget, level: "N1" };
    expect(checks(checkExampleSentence(draft(sentence(toks)), n1, [], config))).toEqual([]);
    toks[4]!.word = { id: "w-rare-2", level: null };
    expect(checks(checkExampleSentence(draft(sentence(toks)), n1, [], config))).toEqual(["unlevelled"]);
  });

  it("3–4: ignores the JMdict level of particles and auxiliaries, which Grammar Points level instead", () => {
    const toks = cat();
    toks[1]!.word = { id: "w-wa", level: "N1" };
    toks[3]!.word = { id: "w-ga", level: "N3" };
    toks[5]!.word = { id: "w-desu", level: null };
    expect(checkExampleSentence(draft(sentence(toks)), nekoTarget, [], config).failures).toEqual([]);
    expect(computedLevel([sentence(toks)])).toBe("N5");
  });

  it("5: the target must appear exactly once at the claimed span", () => {
    const twice = cat();
    twice[0]!.word = { id: "w-neko", level: "N5" };
    expect(checkExampleSentence(draft(sentence(twice)), nekoTarget, [], config).failures).toEqual([
      { check: "target", message: "The target appears 2 times; it must appear exactly once." },
    ]);
    expect(checks(checkExampleSentence(draft(sentence(cat())), { ...nekoTarget, wordId: "w-inu" }, [], config))).toEqual(["target"]);
    expect(checkExampleSentence(draft(sentence(cat())), { ...nekoTarget, span: { start: 2, end: 4 } }, [], config).failures).toEqual([
      { check: "target", message: "The target span 2–4 does not match where it appears (2–3)." },
    ]);
    expect(checks(checkExampleSentence(draft(sentence(cat())), { ...nekoTarget, span: { start: 1, end: 3 } }, [], config))).toEqual(["target"]);
  });

  it("5: resolves a Grammar Point target through its Matcher Rule", () => {
    const desu: ExampleTarget = { type: "grammar_point", rule: { pattern: [{ lemma: "です" }] }, level: "N5", span: { start: 6, end: 8 } };
    expect(checks(checkExampleSentence(draft(sentence(cat())), desu, [], config))).toEqual([]);
  });

  it("6: fails a missing or blank translation", () => {
    for (const translationEn of [null, "  "]) {
      expect(checkExampleSentence(draft(sentence(cat(), { translationEn })), nekoTarget, [], config).failures).toEqual([
        { check: "translation", message: "The English translation is missing." },
      ]);
    }
  });

  it("7: fails a duplicate or near-duplicate of an existing Sentence, ignoring punctuation", () => {
    const report = checkExampleSentence(draft(sentence(cat())), nekoTarget, ["私は猫が好きです", "犬が好き。"], config);
    expect(report.failures).toEqual([{ check: "duplicate", message: "Too close to the existing Sentence 「私は猫が好きです」. Write a different one." }]);
    expect(checks(checkExampleSentence(draft(sentence(cat())), nekoTarget, ["私は猫が好きですね。"], config))).toEqual(["duplicate"]);
    expect(checks(checkExampleSentence(draft(sentence(cat())), nekoTarget, ["私は猫が好きです。"], { ...config, nearDuplicate: 1 }))).toEqual(["duplicate"]);
  });

  it("8: fails a Sentence over its level's length cap", () => {
    const tight = { ...config, lengthCaps: { ...config.lengthCaps, N5: 8 } };
    expect(checkExampleSentence(draft(sentence(cat())), nekoTarget, [], tight).failures).toEqual([
      { check: "length", message: "9 characters; the N5 cap is 8. Shorten it." },
    ]);
    expect(checks(checkExampleSentence(draft(sentence(cat())), nekoTarget, [], { ...config, lengthCaps: { ...config.lengthCaps, N5: 9 } }))).toEqual([]);
  });
});

describe("similarity", () => {
  it("is 1 for equal text, 0 for disjoint text, and handles one-character text", () => {
    expect(similarity("猫だ。", "猫だ")).toBe(1);
    expect(similarity("猫だ", "犬よ")).toBe(0);
    expect(similarity("猫", "猫")).toBe(1);
    expect(similarity("猫", "犬")).toBe(0);
    expect(similarity("あいあい", "あい")).toBeCloseTo(0.5);
    expect(similarity("あいう", "あいえ")).toBe(0.5);
  });
});

describe("Reading Passage checks", () => {
  const passage = (...sentences: CheckedSentence[]) => sentences.map((s) => ({ sentence: s, generatorReading: s.tokens.map((t) => t.reading).join("") }));
  const dog = () => sentence(tokens(["犬", "犬", "名詞", ["w-inu", "N4"], undefined, "いぬ"], ["。", "。", "補助記号"]));

  it("passes when every target appears and the level is within the request", () => {
    const report = checkReadingPassage(passage(sentence(cat()), dog()), [{ type: "word", wordId: "w-inu" }, { type: "grammar_point", rule: { pattern: [{ lemma: "です" }] } }], "N4", [], config);
    expect(report).toEqual({ failures: [], readingDisagreements: [] });
  });

  it("runs checks 1, 6–8 per Sentence but not 4, and collects reading disagreements", () => {
    const rare = sentence(tokens(["鵺", "鵺", "名詞", ["w-nue", null]], ["ぴょ", "ぴょ", "感動詞", null]), { translationEn: null });
    const drafts = [...passage(sentence(cat()), rare), { sentence: dog(), generatorReading: "けん。" }];
    const report = checkReadingPassage(drafts, [], "N4", [dog().text], { ...config, lengthCaps: { ...config.lengthCaps, N4: 8 } });
    expect(checks(report)).toEqual(["length", "word-link", "translation", "duplicate"]);
    expect(report.readingDisagreements).toEqual([{ generator: "けん。", sudachi: "いぬ。" }]);
  });

  it("fails a missing target and a passage above the requested level", () => {
    const report = checkReadingPassage(passage(sentence(cat()), dog()), [{ type: "word", wordId: "w-tori" }, { type: "grammar_point", rule: { pattern: [{ lemma: "だ" }] } }], "N5", [], config);
    expect(report.failures).toEqual([
      { check: "target", message: "The target w-tori does not appear." },
      { check: "target", message: "The target grammar point does not appear." },
      { check: "level", message: "The text is N4, above N5. Replace the harder words or grammar." },
    ]);
  });
});

describe("Japanese Explanation checks", () => {
  const kanji = new Map<string, KanjiFacts>([
    ["動", { level: "N4", joyo: true }],
    ["物", { level: null, joyo: true }],
    ["鵺", { level: null, joyo: false }],
  ]);

  it("passes Japanese text without the headword whose Kanji are levelled or jōyō", () => {
    expect(checkJapaneseExplanation("にゃあと鳴く動物。", ["猫", "ねこ"], new Map([...kanji, ["鳴", { level: "N2", joyo: true }]]))).toEqual([]);
  });

  it("fails Latin script, full-width included", () => {
    expect(checkJapaneseExplanation("pet", [], kanji)).toEqual([{ check: "latin", message: "Write the explanation in Japanese only, with no Latin letters." }]);
    expect(checkJapaneseExplanation("ＰＥＴ", [], kanji).map((f) => f.check)).toEqual(["latin"]);
  });

  it("fails each headword used", () => {
    expect(checkJapaneseExplanation("ねこは猫。", ["猫", "ねこ", "ネコ"], new Map([["猫", { level: "N5", joyo: true }]]))).toEqual([
      { check: "headword", message: "Do not use the headword 「猫」 itself." },
      { check: "headword", message: "Do not use the headword 「ねこ」 itself." },
    ]);
  });

  it("fails each Kanji that is neither levelled nor jōyō, once, and unknown Kanji", () => {
    expect(checkJapaneseExplanation("鵺の鵺と麒", [], kanji)).toEqual([
      { check: "kanji", message: "「鵺」 is neither levelled nor jōyō. Use kana or a common Kanji." },
      { check: "kanji", message: "「麒」 is neither levelled nor jōyō. Use kana or a common Kanji." },
    ]);
    expect(checkJapaneseExplanation("麟", [], new Map([["麟", { level: "N1", joyo: false }]]))).toEqual([]);
  });
});

describe("Matcher Rule self-match", () => {
  it("fails for each of the Grammar Point's examples the rule does not match", () => {
    const rule: MatcherRule = { pattern: [{ lemma: "です" }] };
    const other = sentence(tokens(["猫", "猫", "名詞"], ["だ", "だ", "助動詞"]));
    expect(checkMatcherRule(rule, [sentence(cat()), other])).toEqual([{ check: "matcher-rule", message: "The rule does not match the example 「猫だ」." }]);
    expect(checkMatcherRule(rule, [sentence(cat())])).toEqual([]);
  });
});

describe("Batch Text checks", () => {
  const desu: TextItem = { type: "grammar_point", id: "g-desu", rule: { pattern: [{ lemma: "です" }] } };
  const ga: TextItem = { type: "grammar_point", id: "g-ga", rule: { pattern: [{ lemma: "が" }] } };
  const base = { sentences: [sentence(cat())], level: "N5" as Level, batch: [desu, ga], earlier: [], known: new Set<string>(), length: { min: 1, max: 20 }, blindSpots: [] };

  it("passes when every batch Grammar Point appears and everything else is within reach", () => {
    expect(checkBatchText(base)).toEqual([]);
  });

  it("fails each batch Grammar Point that does not appear", () => {
    const other = sentence(tokens(["犬", "犬", "名詞", ["w-inu", "N5"]], ["だ", "だ", "助動詞"]));
    expect(checkBatchText({ ...base, sentences: [other] })).toEqual([
      { check: "batch-item", message: "The batch grammar point g-desu does not appear. Use it." },
      { check: "batch-item", message: "The batch grammar point g-ga does not appear. Use it." },
    ]);
  });

  it("names a batch Grammar Point by its title when it has one, and by its id when the title is empty", () => {
    const other = sentence(tokens(["犬", "犬", "名詞", ["w-inu", "N5"]]));
    const batch = [{ ...desu, title: "〜です" }, { ...ga, title: "" }];
    expect(checkBatchText({ ...base, sentences: [other], batch }).map((f) => f.message)).toEqual([
      "The batch grammar point 〜です does not appear. Use it.",
      "The batch grammar point g-ga does not appear. Use it.",
    ]);
  });

  it("does not require a batch Grammar Point the Learner already Knows", () => {
    const other = sentence(tokens(["犬", "犬", "名詞", ["w-inu", "N5"]]));
    expect(checkBatchText({ ...base, sentences: [other], known: new Set(["g-desu", "g-ga"]) })).toEqual([]);
  });

  const words = (...levels: Level[]) => sentence(tokens(...levels.map((level, i): Spec => [`語${i}`, `語${i}`, "名詞", [`w-${i}`, level]])));
  const wordFailures = (level: Level, ...levels: Level[]) =>
    checkBatchText({ ...base, level, batch: [], sentences: [words(...levels)], length: { min: 0, max: 99 } }).map((f) => f.message.slice(0, 4));

  it("allows six different Words up to two levels above the text's level", () => {
    expect(wordFailures("N5", "N4", "N3", "N3", "N4", "N3", "N4", "N5")).toEqual([]);
    expect(wordFailures("N3", "N1", "N2", "N1")).toEqual([]);
    const again = checkBatchText({ ...base, batch: [], sentences: [words("N4", "N3", "N3", "N4", "N4", "N4"), words("N4", "N3", "N3", "N4", "N4", "N4")], length: { min: 0, max: 99 } });
    expect(again).toEqual([]);
  });

  it("lets a text go up to three Words over the six", () => {
    expect(wordFailures("N5", "N3", ...Array<Level>(8).fill("N4"))).toEqual([]);
  });

  it("asks a text four Words over to come back to six, hardest first, and never spends the six on a harder Word", () => {
    expect(wordFailures("N5", "N3", ...Array<Level>(9).fill("N4"))).toEqual(["「語0」", "「語7」", "「語8」", "「語9」"]);
    expect(wordFailures("N5", "N2", null, "N4", "N4", "N3")).toEqual(["「語0」", "「語1」"]);
  });

  it.each([["N5", false], ["N4", false], ["N3", true], ["N2", true], ["N1", true], [null, true]] as const)("counts an Unlevelled Word as a harder one at %s: %s", (level, allowed) => {
    expect(wordFailures(level, null)).toEqual(allowed ? [] : ["「語0」"]);
    expect(wordFailures(level, ...Array<Level>(9).fill(null))).toHaveLength(allowed ? 0 : 9);
    expect(wordFailures(level, ...Array<Level>(10).fill(null))).toHaveLength(allowed ? 4 : 10);
  });

  it("sends back an Unlevelled Word before a levelled one", () => {
    expect(wordFailures("N3", null, "N1", "N1", ...Array<Level>(7).fill("N2"))).toEqual(["「語0」", "「語1」", "「語2」", "「語9」"]);
  });

  it("fails a Word far above the text's level, and the Known set never rescues it", () => {
    const hard = sentence(tokens(["象", "象", "名詞", ["w-zou", "N2"]]));
    const expected = [{ check: "out-of-reach", message: "「象」 is N2, above the text's level N5. Replace it." }];
    expect(checkBatchText({ ...base, batch: [], sentences: [hard] })).toEqual(expected);
    expect(checkBatchText({ ...base, batch: [], sentences: [hard], known: new Set(["w-zou"]) })).toEqual(expected);
  });

  const noun = (text: string, level: Level): Spec => [text, text, "名詞", [`w-${text}`, level]];
  const story = (level: Level, specs: Spec[], words: { themeWords?: { text: string }[]; names?: { text: string }[] }) =>
    checkBatchText({ ...base, ...words, level, batch: [], sentences: [sentence(tokens(...specs))], length: { min: 0, max: 99 } }).map((f) => f.message.split(" ")[0]);
  const FIVE = ["魔王", "勇者", "悪役", "令嬢", "婚約"];
  const theme = (count: number) => FIVE.slice(0, count).map((text) => ({ text }));
  const used = (count: number, level: Level = null) => FIVE.slice(0, count).map((text) => noun(text, level));
  const others = (count: number) => ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"].slice(0, count).map((text) => noun(text, "N4"));

  it("allows a theme word far above the level or Unlevelled, wherever it stands", () => {
    const specs = [noun("魔王", null), noun("勇者", "N1"), noun("魔王", null)];
    expect(story("N5", specs, { themeWords: theme(2) })).toEqual([]);
    expect(story("N5", specs, {})).toEqual(["「魔王」", "「勇者」"]);
  });

  it.each([[0, 6], [1, 6], [2, 6], [3, 5], [4, 4], [5, 3]])("with %i hard theme words aims for %i other harder Words and allows three more", (hard, room) => {
    expect(story("N5", [...used(hard), ...others(room + 3)], { themeWords: theme(5) })).toEqual([]);
    expect(story("N5", [...used(hard), ...others(room + 4)], { themeWords: theme(5) })).toHaveLength(4);
  });

  it("does not count a theme word that is unused, repeated, or within the level", () => {
    expect(story("N5", [...used(2), ...used(2), ...others(9)], { themeWords: theme(5) })).toEqual([]);
    expect(story("N5", [...used(5, "N5"), ...others(9)], { themeWords: theme(5) })).toEqual([]);
  });

  it("counts a theme word split into several tokens once, and one the dictionary lacks as Unlevelled", () => {
    const swap = { text: "入れ替わり" };
    const split = [noun("入れ", "N2"), noun("替わり", "N2")];
    expect(story("N5", [...split, ...used(2), ...others(8)], { themeWords: [swap, ...theme(2)] })).toEqual([]);
    expect(story("N5", [...split, ...used(2), ...others(9)], { themeWords: [swap, ...theme(2)] })).toHaveLength(4);
    const missing: Spec = ["入れ替わり", "入れ替わり", "名詞", null];
    expect(story("N5", [missing, ...used(2), ...others(9)], { themeWords: [swap, ...theme(2)] })).toHaveLength(4);
  });

  it("allows a name split into two tokens, without using up any room", () => {
    const specs = [noun("ジョ", null), noun("ナサン", "N1"), ...used(2), ...others(9)];
    expect(story("N5", specs, { themeWords: theme(2), names: [{ text: "ジョナサン" }] })).toEqual([]);
    expect(story("N5", specs, { themeWords: theme(2) })).toEqual(["「ジョ」", "「ナサン」"]);
  });

  it("still judges a Word that only contains or overlaps a theme word", () => {
    expect(story("N5", [noun("電波", "N1")], { themeWords: [{ text: "波" }] })).toEqual(["「電波」"]);
    expect(story("N5", [noun("波乱", "N1")], { themeWords: [{ text: "波" }] })).toEqual(["「波乱」"]);
    expect(story("N5", [noun("魔王", "N1"), noun("象", "N1")], { themeWords: [{ text: "魔王" }] })).toEqual(["「象」"]);
  });

  it("spends no room on an Unlevelled theme word in an Unlevelled text beyond the eight", () => {
    const unlevelled = (count: number) => ["甲", "乙", "丙", "丁", "戊", "己", "庚"].slice(0, count).map((text) => noun(text, null));
    expect(story(null, [...used(5), ...unlevelled(6)], { themeWords: theme(5) })).toEqual([]);
    expect(story(null, [...used(5), ...unlevelled(7)], { themeWords: theme(5) })).toEqual(["「丁」", "「戊」", "「己」", "「庚」"]);
  });

  it("allows a Word at or below the text's level", () => {
    const s = sentence(tokens(["猫", "猫", "名詞", ["w-neko", "N5"]], ["象", "象", "名詞", ["w-zou", "N4"]]));
    expect(checkBatchText({ ...base, level: "N4", batch: [], sentences: [s], length: { min: 0, max: 99 } })).toEqual([]);
  });

  it("fails an Unlevelled Word in a levelled text, once", () => {
    const s = sentence(tokens(["鵺", "鵺", "名詞", ["w-nue", null]], ["鵺", "鵺", "名詞", ["w-nue", null]]));
    expect(checkBatchText({ ...base, batch: [], sentences: [s], length: { min: 0, max: 99 } })).toEqual([
      { check: "out-of-reach", message: "「鵺」 is Unlevelled, so it is not within the text's level N5. Replace it." },
    ]);
  });

  it("fails each Grammar Point above the level and not Known, once; the batch's own Grammar Points are exempt", () => {
    const s = sentence(tokens(["猫", "猫", "名詞", ["w-neko", "N5"]], ["です", "です", "助動詞"]), {
      grammar: [{ id: "g-hard", level: "N2" }, { id: "g-hard", level: "N2" }, { id: "g-desu", level: "N1" }],
    });
    const options = { ...base, batch: [desu], sentences: [s], length: { min: 0, max: 99 } };
    expect(checkBatchText(options)).toEqual([{ check: "out-of-reach", message: "「g-hard」 is N2 and not Known to the Learner. Replace it." }]);
    expect(checkBatchText({ ...options, known: new Set(["g-hard"]) })).toEqual([]);
  });

  const niSotte: TextItem = {
    type: "grammar_point",
    id: "g-sotte",
    rule: { pattern: [{ partOfSpeech: ["名詞"] }, { lemma: "に" }, { lemma: "沿う" }, { gap: 1 }, { endsWith: "て" }] },
  };
  const along = (noun: Level): Spec[] => [["川", "川", "名詞", ["w-kawa", noun]], ["に", "に", "助詞"], ["沿っ", "沿う", "動詞", ["w-sou", "N1"]], ["て", "て", "助詞"]];

  it("allows the words a batch or earlier Grammar Point is made of, whatever their level", () => {
    const options = { ...base, batch: [], sentences: [sentence(tokens(...along("N5")))], length: { min: 0, max: 99 } };
    expect(checkBatchText({ ...options, batch: [niSotte] })).toEqual([]);
    expect(checkBatchText({ ...options, earlier: [niSotte] })).toEqual([]);
    expect(checkBatchText(options).map((f) => f.message)).toEqual(["「沿っ」 is N1, above the text's level N5. Replace it."]);
  });

  it("still judges a word the Grammar Point only takes by its part of speech or skips in a gap", () => {
    const skipped = sentence(tokens(...along("N2").slice(0, 3), ["鵺", "鵺", "名詞", ["w-nue", null]], ["て", "て", "助詞"]));
    expect(checkBatchText({ ...base, batch: [niSotte], sentences: [skipped], length: { min: 0, max: 99 } }).map((f) => f.message)).toEqual([
      "「川」 is N2, above the text's level N5. Replace it.",
      "「鵺」 is Unlevelled, so it is not within the text's level N5. Replace it.",
    ]);
  });

  it("judges the same word where it is not part of the Grammar Point", () => {
    const alone = sentence(tokens(["沿う", "沿う", "動詞", ["w-sou", "N1"]]));
    const s = [sentence(tokens(...along("N5"))), alone];
    expect(checkBatchText({ ...base, batch: [niSotte], sentences: s, length: { min: 0, max: 99 } }).map((f) => f.check)).toEqual(["out-of-reach"]);
  });

  it("does not count particles, auxiliaries, symbols, proper nouns or numbers, even when they link to a Word above the level", () => {
    const s = sentence(
      tokens(
        ["猫", "猫", "名詞", ["w-neko", "N5"]],
        ["は", "は", "助詞,係助詞", ["w-wa", "N1"]],
        ["です", "です", "助動詞", ["w-desu", "N1"]],
        ["。", "。", "補助記号,句点", ["w-maru", null]],
        ["東京", "東京", "名詞,固有名詞", ["w-tokyo", null]],
        ["百", "百", "名詞,数詞", ["w-hyaku", "N2"]],
      ),
    );
    expect(checkBatchText({ ...base, batch: [], sentences: [s], length: { min: 0, max: 99 } })).toEqual([]);
  });

  it("for an Unlevelled text allows any levelled Word and up to nine Unlevelled ones", () => {
    expect(wordFailures(null, "N1", ...Array<Level>(9).fill(null))).toEqual([]);
    expect(checkBatchText({ ...base, level: null, batch: [], sentences: [words("N1", ...Array<Level>(10).fill(null))], length: { min: 50, max: 99 } }).map((f) => f.message)).toEqual([
      ...[7, 8, 9, 10].map((n) => `「語${n}」 is Unlevelled, so it is not within the text's level. Replace it.`),
      "23 characters; aim for 50–99.",
    ]);
  });

  it("needs at least half of the earlier Grammar Points", () => {
    const point = (id: string, lemma: string): TextItem => ({ type: "grammar_point", id, rule: { pattern: [{ lemma }] } });
    const earlier = [point("g-wa", "は"), point("g-no", "の"), point("g-to", "と")];
    expect(checkBatchText({ ...base, earlier })).toEqual([{ check: "reuse", message: "Only 1 of the 3 given items appear; use at least half. Missing: 「g-no」、「g-to」." }]);
    expect(checkBatchText({ ...base, earlier: earlier.slice(0, 2) })).toEqual([]);
  });

  it("keeps the whole text within the length range, inclusive", () => {
    expect(checkBatchText({ ...base, length: { min: 9, max: 9 } })).toEqual([]);
    expect(checkBatchText({ ...base, length: { min: 10, max: 20 } })).toEqual([{ check: "length", message: "9 characters; aim for 10–20." }]);
    expect(checkBatchText({ ...base, length: { min: 1, max: 8 } }).map((f) => f.check)).toEqual(["length"]);
  });
});

describe("Practice Text checks", () => {
  const weakest: TextItem[] = [
    { type: "grammar_point", id: "g-desu", rule: { pattern: [{ lemma: "です" }] } },
    { type: "grammar_point", id: "g-no", rule: { pattern: [{ lemma: "の" }] } },
  ];

  it("passes within reach, with half the weakest items, within length", () => {
    expect(checkPracticeText({ sentences: [sentence(cat())], level: "N5", weakest, known: new Set(), length: { min: 1, max: 20 } })).toEqual([]);
  });

  it("allows the words a weakest Grammar Point is made of", () => {
    const s = sentence(tokens(["限り", "限り", "名詞", ["w-kagiri", "N1"]]));
    const kagiri: TextItem = { type: "grammar_point", id: "g-kagiri", rule: { pattern: [{ endsWith: "限り" }] } };
    expect(checkPracticeText({ sentences: [s], level: "N2", weakest: [kagiri], known: new Set(), length: { min: 1, max: 20 } })).toEqual([]);
  });

  it("fails out-of-reach items, too few weakest items and a bad length", () => {
    const s = sentence(tokens(["象", "象", "名詞", ["w-zou", "N3"]]));
    expect(checkPracticeText({ sentences: [s], level: "N4", weakest, known: new Set(), length: { min: 5, max: 20 } }).map((f) => f.check)).toEqual([
      "out-of-reach",
      "reuse",
      "length",
    ]);
  });
});

describe("Blind Spots", () => {
  const swimTe = (form: string): CheckedSentence => sentence(tokens(["泳い", "泳ぐ", "動詞", null, form], ["で", "て", "助詞"]));
  const quiet = sentence(tokens(["静か", "静か", "形状詞"], ["に", "に", "助詞"], ["し", "する", "動詞"], ["ない", "ない", "助動詞"], ["で", "で", "助詞"], ["ください", "下さる", "動詞"]));
  const spot = { id: "s", description: "a wrong thing", pattern: [{ lemma: "泳ぐ", conjugationForm: "連用形-撥音便" }] as [{ lemma: string; conjugationForm: string }] };

  it("matches over tokens: 泳いで passes and 泳んで fails", () => {
    expect(checkBlindSpots([swimTe("連用形-イ音便")], BLIND_SPOTS, new Set(), [])).toEqual([]);
    expect(checkBlindSpots([swimTe("連用形-撥音便")], BLIND_SPOTS, new Set(), [])).toEqual([
      { check: "blind-spot", message: "The sentence 「泳いで」 contains a known mistake: a wrong 泳ぐ conjugation. Rewrite it." },
    ]);
  });

  it("fails 〜ないでください after a verb that is good behaviour", () => {
    expect(checkBlindSpots([quiet], BLIND_SPOTS, new Set(), []).map((f) => f.message)).toEqual([
      "The sentence 「静かにしないでください」 contains a known mistake: 〜ないでください forbidding good behaviour. Rewrite it.",
    ]);
    const naughty = sentence(tokens(["走ら", "走る", "動詞"], ["ない", "ない", "助動詞"], ["で", "で", "助詞"], ["ください", "下さる", "動詞"]));
    expect(checkBlindSpots([naughty], BLIND_SPOTS, new Set(), [])).toEqual([]);
  });

  it("fails 〜たことがある only when a specific time comes before it", () => {
    const made = (time: string, lemma: string) =>
      sentence(tokens([time, lemma, "名詞"], ["、", "、", "補助記号"], ["京都", "京都", "名詞"], ["に", "に", "助詞"], ["行っ", "行く", "動詞"], ["た", "た", "助動詞"], ["こと", "事", "名詞"], ["が", "が", "助詞"], ["ある", "有る", "動詞"]));
    const plain = sentence(tokens(["京都", "京都", "名詞"], ["に", "に", "助詞"], ["行っ", "行く", "動詞"], ["た", "た", "助動詞"], ["こと", "事", "名詞"], ["が", "が", "助詞"], ["ある", "有る", "動詞"]));
    expect(checkBlindSpots([plain], BLIND_SPOTS, new Set(), [])).toEqual([]);
    for (const [time, lemma] of [["昨日", "昨日"], ["先週", "先週"], ["去年", "去年"]]) {
      expect(checkBlindSpots([made(time!, lemma!)], BLIND_SPOTS, new Set(), [])).toHaveLength(1);
    }
  });

  it("never gives a corrected sentence in the reason", () => {
    const [failure] = checkBlindSpots([swimTe("連用形-撥音便")], BLIND_SPOTS, new Set(), []);
    expect(failure!.message).not.toContain("泳いだ");
  });

  it("applies a Blind Spot tied to a Grammar Point only when it is in the batch or Known", () => {
    const tied = [{ ...spot, grammarPointId: "g-x" }];
    const s = [swimTe("連用形-撥音便")];
    expect(checkBlindSpots(s, tied, new Set(), [])).toEqual([]);
    expect(checkBlindSpots(s, tied, new Set(["g-x"]), [])).toHaveLength(1);
    expect(checkBlindSpots(s, tied, new Set(), [{ id: "g-x" }])).toHaveLength(1);
    expect(checkBlindSpots(s, tied, new Set(["g-other"]), [{ id: "g-other" }])).toEqual([]);
  });

  it("reports one failure per sentence per Blind Spot", () => {
    const s = swimTe("連用形-撥音便");
    expect(checkBlindSpots([s, s], [spot, { ...spot, id: "t" }], new Set(), [])).toHaveLength(4);
  });

  it("validates the table: unknown keys, repeated ids, empty patterns, blank text", () => {
    const ok = { id: "a", description: "d", pattern: [{ lemma: "x" }] };
    expect(parseBlindSpots([ok])).toEqual([ok]);
    for (const bad of [[{ ...ok, extra: 1 }], [ok, ok], [{ ...ok, pattern: [] }], [{ ...ok, pattern: [{}] }], [{ ...ok, description: " " }], [{ ...ok, id: "" }], "x"]) {
      expect(() => parseBlindSpots(bad)).toThrow(/^invalid blind spots/);
    }
  });

  it("is returned after required and within-reach failures by checkBatchText", () => {
    const hard = sentence(tokens(["泳", "泳ぐ", "動詞", ["w-oyogu", "N1"], "連用形-撥音便"]));
    const desu: TextItem = { type: "grammar_point", id: "g-desu", rule: { pattern: [{ lemma: "です" }] } };
    const checks = checkBatchText({ sentences: [hard], level: "N5", batch: [desu], earlier: [], known: new Set(), length: { min: 0, max: 99 }, blindSpots: BLIND_SPOTS }).map((f) => f.check);
    expect(checks).toEqual(["batch-item", "out-of-reach", "blind-spot"]);
  });
});

describe("helper tokens", () => {
  const unlevelled: [string, null] = ["w-helper", null];
  const reach = (toks: LinkedToken[]) => checkPracticeText({ sentences: [sentence(toks)], level: "N5", weakest: [], known: new Set(), length: { min: 1, max: 40 } });
  const takaku: Spec = ["高く", "高い", "形容詞,一般", ["w-takai", "N5"], "連用形-一般"];
  const nai: Spec = ["ない", "ない", "形容詞,非自立可能", unlevelled, "終止形-一般"];
  const desu: Spec = ["です", "です", "助動詞", null, "終止形-一般"];

  it.each<[string, Spec[]]>([
    ["高くないです", [takaku, nai, desu]],
    ["高くはないです", [takaku, ["は", "は", "助詞,係助詞"], nai, desu]],
    ["静かじゃないです", [["静か", "静か", "形状詞,一般", ["w-shizuka", "N5"]], ["じゃ", "だ", "助動詞", null, "連用形-融合"], nai, desu]],
    ["学生ではない", [["学生", "学生", "名詞,普通名詞", ["w-gakusei", "N5"]], ["で", "で", "助詞,格助詞"], ["は", "は", "助詞,係助詞"], nai]],
    ["見てみる", [["見", "見る", "動詞,非自立可能", ["w-miru", "N5"], "連用形-一般"], ["て", "て", "助詞,接続助詞"], ["みる", "みる", "動詞,非自立可能", unlevelled]]],
    ["読んでみる", [["読ん", "読む", "動詞,一般", ["w-yomu", "N5"], "連用形-撥音便"], ["で", "で", "助詞,接続助詞"], ["みる", "みる", "動詞,非自立可能", unlevelled]]],
  ])("does not judge the helper in %s as a Word", (_, specs) => {
    expect(reach(tokens(...specs))).toEqual([]);
  });

  it.each<[string, Spec[]]>([
    ["時間がない", [["時間", "時間", "名詞,普通名詞", ["w-jikan", "N5"]], ["が", "が", "助詞,格助詞"], nai]],
    ["お金はない", [["お金", "お金", "名詞,普通名詞", ["w-okane", "N5"]], ["は", "は", "助詞,係助詞"], nai]],
    ["ない", [nai]],
    ["早く行く", [["早く", "早い", "形容詞,一般", ["w-hayai", "N5"], "連用形-一般"], ["行く", "行く", "動詞,非自立可能", unlevelled]]],
    ["暑いからいる", [["暑い", "暑い", "形容詞,一般", ["w-atsui", "N5"], "終止形-一般"], ["から", "から", "助詞,接続助詞"], ["いる", "いる", "動詞,非自立可能", unlevelled]]],
  ])("still judges the independent word in %s", (_, specs) => {
    expect(checks({ failures: reach(tokens(...specs)) })).toEqual(["out-of-reach"]);
  });

  it("leaves the helper out of the word-link, level and Unlevelled checks of an Example", () => {
    const toks = tokens(takaku, ["ない", "ない", "形容詞,非自立可能", null, "終止形-一般"], desu);
    const target: ExampleTarget = { type: "word", wordId: "w-takai", level: "N5", span: { start: 0, end: 2 } };
    expect(checkExampleSentence({ sentence: sentence(toks), generatorReading: "高くないです" }, target, [], config).failures).toEqual([]);
    toks[1]!.word = { id: "w-helper", level: "N1" };
    expect(computedLevel([sentence(toks)])).toBe("N5");
    toks[1]!.word = { id: "w-helper", level: null };
    expect(checkExampleSentence({ sentence: sentence(toks), generatorReading: "高くないです" }, target, [], config).failures).toEqual([]);
  });
});
