import { useRef, useState } from "react";
import type { StudyItemId } from "@ibbun/shared";
import type { FacetName, Question, Submission, Verdict } from "../contract.ts";
import { checkLocally, retryMessage, type Inputs } from "./check.ts";
import type { CramClient } from "./client.ts";

type Way = { taken?: StudyItemId; revealed?: boolean };

export type Answered = Pick<Extract<Verdict, { status: "graded" }>, "passed" | "results"> & Way;

export const useAnswering = (question: Question, client: CramClient) => {
  const [inputs, setInputs] = useState<Inputs>({});
  const [attempts, setAttempts] = useState<Submission["attempts"]>([]);
  const [hintOpen, setHintOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [busy, setBusy] = useState(false);
  const startedAt = useRef(Date.now());
  const typed = question.facets.map(({ facet }) => ({ facet, input: inputs[facet] || "" }));

  const send = async ({ taken, revealed = false }: Way) => {
    setBusy(true);
    setNote(null);
    const facets = taken ? typed.map(({ facet }) => ({ facet, input: "" })) : typed;
    const result = await client.submit({
      studyItemId: question.studyItemId,
      exampleId: question.exampleId,
      facets,
      attempts,
      hintsOpened: hintOpen ? ["hint"] : [],
      revealed,
      ...(taken && { taken }),
      timeToAnswerMs: Date.now() - startedAt.current,
    });
    setBusy(false);
    if (!result.ok) return setNote(result.message);
    if (result.data.status === "retry") return setNote(retryMessage(result.data.results));
    setAnswered({ passed: result.data.passed, results: result.data.results, taken, revealed });
  };

  const check = () => {
    const message = retryMessage(checkLocally(question.facets, inputs));
    if (message === null) return void send({});
    setNote(message);
    setAttempts((tries) => [...tries, ...typed.filter((t) => t.input.trim() !== "")]);
  };

  return {
    typed,
    hintOpen,
    note,
    answered,
    busy,
    check,
    take: (taken: StudyItemId) => void (busy || send({ taken })),
    reveal: () => void send({ revealed: true }),
    openHint: () => setHintOpen(true),
    type: (facet: FacetName, value: string) => setInputs((now) => ({ ...now, [facet]: value })),
  };
};

export type Answering = ReturnType<typeof useAnswering>;
