import { parseBlindSpots } from "./blind-spots.ts";

const SPECIFIC_TIMES = [
  ["yesterday", "昨日"],
  ["day-before-yesterday", "一昨日"],
  ["last-night", "昨夜"],
  ["this-morning", "今朝"],
  ["last-week", "先週"],
  ["last-month", "先月"],
  ["last-year", "去年"],
  ["last-year-formal", "昨年"],
] as const;

const NAI_DE_KUDASAI = [{ lemma: "ない", partOfSpeech: ["助動詞"] }, { lemma: "で" }, { lemma: "下さる" }];

export const BLIND_SPOTS = parseBlindSpots([
  {
    id: "swim-wrong-te-form",
    description: "a wrong 泳ぐ conjugation",
    pattern: [{ lemma: "泳ぐ", conjugationForm: "連用形-撥音便" }],
  },
  {
    id: "nai-de-kudasai-shizuka",
    description: "〜ないでください forbidding good behaviour",
    pattern: [{ lemma: "静か" }, { lemma: "に" }, { lemma: "する" }, ...NAI_DE_KUDASAI],
  },
  {
    id: "nai-de-kudasai-mamoru",
    description: "〜ないでください forbidding good behaviour",
    pattern: [{ lemma: "守る" }, ...NAI_DE_KUDASAI],
  },
  {
    id: "nai-de-kudasai-ki-wo-tsukeru",
    description: "〜ないでください forbidding good behaviour",
    pattern: [{ lemma: "気" }, { lemma: "を" }, { lemma: "付ける" }, ...NAI_DE_KUDASAI],
  },
  ...SPECIFIC_TIMES.map(([name, lemma]) => ({
    id: `ta-koto-ga-aru-${name}`,
    description: "〜たことがある used with a specific time",
    pattern: [{ lemma }, { gap: 10 }, { lemma: "た" }, { lemma: "事" }, { lemma: "が" }, { lemma: "有る" }],
  })),
]);
