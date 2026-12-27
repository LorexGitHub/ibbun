import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, type InitialEntry } from "react-router";
import { vi } from "vitest";
import { n5Fixture } from "@ibbun/content-graph/testing";
import type { StudyItemId } from "@ibbun/shared";
import type { CramItem, Question, Submission } from "../contract.ts";
import type { CramClient } from "./client.ts";
import { CramScreen, PracticeScreen } from "./CramScreen.tsx";

const { ids } = n5Fixture();
export const ID_A = ids.grammar["〜です"]!;
export const ID_B = ids.grammar["〜は"]!;
export const EXAMPLE_ID = "00000000-0000-4000-8000-0000000000e1";

const summary = (id: StudyItemId, pattern: string, meaning: string): CramItem => ({ id, type: "grammar_point", level: "N5", label: `〜${pattern}`, pattern, reading: null, meaning, mastery: "new" });
export const YAMA = summary(ID_A, "山", "mountain");
export const KAWA = summary(ID_B, "川", "river");

const cardOf = ({ id, pattern, meaning }: CramItem) => ({ studyItemId: id, pattern, meaning: meaning! });

export const question = (studyItemId: StudyItemId, over: Partial<Question> = {}): Question => ({
  studyItemId,
  exampleId: EXAMPLE_ID,
  sentence: { before: "先週、", target: "山", after: "に登りました。" },
  translationEn: "I climbed it last week.",
  hint: "tall",
  facets: [
    {
      facet: "japanese",
      label: "The missing Japanese",
      answerData: { facet: "japanese", accepted: [{ id: "a", written: "山", reading: "やま" }], alternates: [{ id: "b", written: "お山", message: "That works, but we want the plain form." }], knownWrong: [] },
    },
  ],
  cards: [cardOf(KAWA), cardOf(YAMA)],
  ...over,
});

const passes = ({ taken, revealed, studyItemId, facets }: Submission) => !revealed && (taken ? taken === studyItemId : facets[0]!.input === "やま");

export const fakeClient = (over: Partial<CramClient> = {}): CramClient => ({
  items: vi.fn(async () => ({ ok: true as const, data: [YAMA, KAWA] })),
  question: vi.fn(async (id) => ({ ok: true as const, data: question(id) })),
  submit: vi.fn(async (submission) => {
    const passed = passes(submission);
    return { ok: true as const, data: { status: "graded" as const, passed, results: [{ facet: "japanese" as const, outcome: passed ? ("pass" as const) : ("fail" as const) }] } };
  }),
  ...over,
});

const Where = () => {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
};

export const openCram = (client: CramClient = fakeClient(), at: InitialEntry = "/cram") =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/cram" element={<CramScreen client={client} />} />
        <Route path="/cram/practice" element={<PracticeScreen client={client} />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
