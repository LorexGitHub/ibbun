import { useState } from "react";
import { SessionCount } from "@ibbun/ui";
import type { Batch, QuizAnswer, QuizPrompt } from "../contract.ts";
import { QuestionCard } from "./QuestionCard.tsx";
import { answered, isFinished, startQuiz } from "./queue.ts";

type Props = { prompts: QuizPrompt[]; preferences: Batch["preferences"]; failed: string | null; onPassed: (answers: QuizAnswer[]) => void };

export const Quiz = ({ prompts, preferences, failed, onPassed }: Props) => {
  const [quiz, setQuiz] = useState(() => startQuiz(prompts));
  const [down, setDown] = useState(false);
  const prompt = quiz.queue[0];
  if (!prompt) return null;
  return (
    <QuestionCard
      key={quiz.asked}
      prompt={prompt}
      preferences={preferences}
      down={down}
      onTurn={() => setDown(!down)}
      count={<SessionCount at={quiz.answers.length + 1} of={prompts.length} />}
      failed={failed}
      onDone={(reply) => {
        const next = answered(quiz, reply);
        if (isFinished(next)) onPassed(next.answers);
        else setQuiz(next);
      }}
    />
  );
};
