import { useRef, useState } from "react";
import type { StudyItemId } from "@ibbun/shared";
import type { DueResponse, Facet, Hint, ReviewPrompt, SubmitRequest, SubmitResponse } from "../contract.ts";
import { notAnswers, typedFor } from "./check.ts";

export type Submit = (request: Omit<SubmitRequest, "kind">) => Promise<SubmitResponse>;
export type Preferences = DueResponse["preferences"];
type Notes = Partial<Record<Facet, string>>;
type Way = { taken?: StudyItemId; revealed?: boolean };

export type Answered = { response: SubmitResponse; revealed: boolean; taken?: StudyItemId };

const triedOf = (attempts: Partial<Record<Facet, string[]>>, facet: Facet): string[] => {
  const { [facet]: tried = [] } = attempts;
  return tried;
};

export const useAnswering = (prompt: ReviewPrompt, preferences: Preferences, submit: Submit) => {
  const started = useRef(Date.now());
  const attempts = useRef<Partial<Record<Facet, string[]>>>({});
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Notes>({});
  const [opened, setOpened] = useState<Hint[]>([]);
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const send = async ({ taken, revealed = false }: Way) => {
    setBusy(true);
    setFailed(null);
    const facets = prompt.facets.map(({ facet }) => ({ facet, input: taken ? "" : typedFor(inputs, facet), attempts: triedOf(attempts.current, facet) }));
    const request = { studyItemId: prompt.studyItemId, exampleId: prompt.exampleId, facets, hintsOpened: opened, revealed, timeToAnswerMs: Date.now() - started.current };
    try {
      const response = await submit(taken ? { ...request, taken } : request);
      setAnswered({ response, revealed, taken });
    } catch {
      setFailed("Your answer was not saved. Try again.");
    }
    setBusy(false);
  };

  const refuse = (refused: ReturnType<typeof notAnswers>) => {
    setNotes(Object.fromEntries(refused.map((r) => [r.facet, r.note])));
    for (const r of refused) if (r.input.trim() !== "") attempts.current[r.facet] = [...triedOf(attempts.current, r.facet), r.input];
    setInputs((now) => ({ ...now, ...Object.fromEntries(refused.map((r) => [r.facet, ""])) }));
  };

  const check = () => {
    const refused = notAnswers(prompt.facets, inputs, preferences.convertRomaji);
    if (refused.length === 0) void send({});
    else refuse(refused);
  };

  return {
    inputs,
    notes,
    opened,
    answered,
    busy,
    failed,
    check,
    take: (taken: StudyItemId) => void (busy || send({ taken })),
    reveal: () => void send({ revealed: true }),
    type: (facet: Facet, value: string) => setInputs((now) => ({ ...now, [facet]: value })),
    open: (hint: Hint) => setOpened((now) => (now.includes(hint) ? now : [...now, hint])),
  };
};

export type Answering = ReturnType<typeof useAnswering>;
