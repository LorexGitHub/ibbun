import { useRef, useState, type FormEvent } from "react";
import type { Facet, GrabCard, QuizPrompt } from "../contract.ts";
import { notAnswers, tryFacet, type PromptFacet } from "./check.ts";
import type { Given, Reply } from "./queue.ts";

type Notes = Partial<Record<Facet, string>>;
type Marked = { facet: PromptFacet; input: string; passed: boolean; message?: string };
export type Answered = { passed: boolean; marked: Marked[]; taken?: GrabCard };

const perFacet = <T,>(empty: () => T): Record<Facet, T> => ({ cloze: empty() });

export const useQuestion = (prompt: QuizPrompt, convertRomaji: boolean, onDone: (reply: Reply) => void) => {
  const started = useRef(Date.now());
  const attempts = useRef(perFacet<string[]>(() => []));
  const [inputs, setInputs] = useState(perFacet(() => ""));
  const [notes, setNotes] = useState<Notes>({});
  const [answered, setAnswered] = useState<Answered | null>(null);

  const refuse = (refused: ReturnType<typeof notAnswers>) => {
    setNotes(Object.fromEntries(refused.map((r) => [r.facet, r.note])));
    for (const r of refused) attempts.current[r.facet] = [...attempts.current[r.facet], r.input];
    setInputs((now) => ({ ...now, ...Object.fromEntries(refused.map((r) => [r.facet, ""])) }));
  };

  const mark = () => {
    const marked = prompt.facets.map((facet) => {
      const input = inputs[facet.facet];
      const { result } = tryFacet(facet, input, convertRomaji);
      return { facet, input, passed: result.outcome === "pass", message: result.message };
    });
    setAnswered({ passed: marked.every((m) => m.passed), marked });
  };

  const take = (card: GrabCard) => {
    const passed = card.studyItemId === prompt.studyItemId;
    setAnswered({ passed, taken: card, marked: prompt.facets.map((facet) => ({ facet, input: passed ? "" : card.pattern, passed })) });
  };

  const givenOf = ({ marked }: Answered): Given[] => marked.map((m) => ({ facet: m.facet.facet, input: m.input, passed: m.passed, attempts: attempts.current[m.facet.facet] }));

  return {
    inputs,
    notes,
    answered,
    take,
    type: (facet: Facet, value: string) => setInputs((now) => ({ ...now, [facet]: value })),
    check: (event: FormEvent) => {
      event.preventDefault();
      const refused = notAnswers(prompt.facets, inputs, convertRomaji);
      if (refused.length > 0) refuse(refused);
      else mark();
    },
    next: (now: Answered) => onDone({ given: givenOf(now), taken: now.passed ? now.taken?.studyItemId : undefined, timeToAnswerMs: Date.now() - started.current }),
  };
};

export type Question = ReturnType<typeof useQuestion>;
