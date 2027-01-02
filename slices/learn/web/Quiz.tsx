import { useState } from "react";
import { SessionTitle } from "@ibbun/ui";
import type { Batch, QuizAnswer, QuizPrompt } from "../contract.ts";
import { Progress } from "./Progress.tsx";
import { QuestionCard } from "./QuestionCard.tsx";
import { answered, isFinished, startQuiz } from "./queue.ts";
import { rich } from "./words.ts";

type Props = { prompts: QuizPrompt[]; preferences: Batch["preferences"]; failed: string | null; sending: boolean; onPassed: (answers: QuizAnswer[]) => void };

export const Quiz = ({ prompts, preferences, failed, sending, onPassed }: Props) => {
  const [quiz, setQuiz] = useState(() => startQuiz(prompts));
  const [down, setDown] = useState(false);
  const prompt = quiz.queue[0];
  if (!prompt) return null;
  return (
    <>
      <SessionTitle>
        <h1>
          {rich("{left} to take", { left: <b>{quiz.queue.length}</b> })}
        </h1>
      </SessionTitle>
      <QuestionCard
        key={quiz.asked}
        prompt={prompt}
        preferences={preferences}
        down={down}
        onTurn={() => setDown(!down)}
        progress={<Progress done={quiz.answers.length} of={prompts.length} />}
        failed={failed}
        sending={sending}
        onDone={(reply) => {
          const next = answered(quiz, reply);
          if (isFinished(next)) onPassed(next.answers);
          else setQuiz(next);
        }}
      />
    </>
  );
};
