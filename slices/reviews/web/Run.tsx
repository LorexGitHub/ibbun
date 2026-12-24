import { useState, type ReactNode } from "react";
import { SessionCount, useHome } from "@ibbun/ui";
import type { DueResponse, ReviewPrompt, SubmitResponse } from "../contract.ts";
import { ReviewCard, type Submit } from "./ReviewCard.tsx";

export const Run = (props: {
  prompts: ReviewPrompt[];
  preferences: DueResponse["preferences"];
  submit: Submit;
  title?: ReactNode;
  onResult?: (prompt: ReviewPrompt, result: SubmitResponse) => void;
  onFinish: () => void;
}) => {
  const { prompts, preferences, submit, title, onResult, onFinish } = props;
  const [at, setAt] = useState(0);
  const { resting } = useHome();
  const prompt = prompts[at];
  if (!prompt) return null;
  const done = (result: SubmitResponse) => {
    onResult?.(prompt, result);
    if (at + 1 < prompts.length) setAt(at + 1);
    else onFinish();
  };
  return (
    <>
      {!resting && <SessionCount at={at + 1} of={prompts.length} />}
      <ReviewCard key={prompt.exampleId + at} prompt={prompt} preferences={preferences} submit={submit} title={title} onDone={done} />
    </>
  );
};
