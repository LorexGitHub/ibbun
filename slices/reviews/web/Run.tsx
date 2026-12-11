import { useState, type ReactNode } from "react";
import { SessionCount } from "@ibbun/ui";
import type { DueResponse, ReviewPrompt, SubmitResponse } from "../contract.ts";
import { ReviewCard, type Submit } from "./ReviewCard.tsx";

/** Works through prompts one after another, telling `onResult` how each went and `onFinish` when the last is done. Every answer is one fewer left. */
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
  const prompt = prompts[at];
  if (!prompt) return null;
  const done = (result: SubmitResponse) => {
    onResult?.(prompt, result);
    if (at + 1 < prompts.length) setAt(at + 1);
    else onFinish();
  };
  const count = { of: prompts.length, left: (result: SubmitResponse | null) => prompts.length - at - (result ? 1 : 0) };
  return (
    <>
      <SessionCount at={at + 1} of={prompts.length} />
      <ReviewCard key={prompt.exampleId + at} prompt={prompt} preferences={preferences} submit={submit} count={count} title={title} onDone={done} />
    </>
  );
};
