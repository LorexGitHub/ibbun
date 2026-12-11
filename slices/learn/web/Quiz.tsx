import { useState } from "react";
import type { Water } from "@ibbun/ui";
import type { QuizAnswer, QuizPrompt } from "../contract.ts";
import { QuestionCard } from "./QuestionCard.tsx";
import { answered, isFinished, startQuiz } from "./queue.ts";

type Preferences = { convertRomaji: boolean; explanations: "english" | "japanese" | "both" };

/** Asks every question; one answered wrong comes round again until all are right, then hands back the correct answers. */
export const Quiz = ({ prompts, preferences, failed, water, onPassed }: { prompts: QuizPrompt[]; preferences: Preferences; failed: string | null; water: Water; onPassed: (answers: QuizAnswer[]) => void }) => {
  const [quiz, setQuiz] = useState(() => startQuiz(prompts));
  const prompt = quiz.queue[0];
  if (!prompt) return null;
  return (
    <QuestionCard
      key={quiz.asked}
      prompt={prompt}
      preferences={preferences}
      water={water}
      head={
        <header className="quiz-head">
          <h2>Quiz</h2>
          <p className="muted">{quiz.queue.length} left</p>
          {failed && <p role="alert">{failed}</p>}
        </header>
      }
      onDone={(given, ms) => {
        const next = answered(quiz, given, ms);
        if (isFinished(next)) onPassed(next.answers);
        else setQuiz(next);
      }}
    />
  );
};
