import { useState } from "react";
import { SessionCount } from "@ibbun/ui";
import type { Batch, QuizAnswer } from "../contract.ts";
import { batchWater, HIGH_WATER, isOver, metShare, quizOf, tallyOf, type Tally } from "./batch-view.ts";
import type { LearnApi } from "./learn-client.ts";
import { LessonCard } from "./LessonCard.tsx";
import { Quiz } from "./Quiz.tsx";

/**
 * The lessons of a batch one by one, counted against the batch's fixed size, then the quiz. An item marked as
 * Known keeps its place in the count and skips the quiz.
 */
export const Session = ({ batch, api, now, onFinished }: { batch: Batch; api: LearnApi; now: boolean; onFinished: (tally: Tally) => void }) => {
  const { items } = batch;
  const [at, setAt] = useState(0);
  const [known, setKnown] = useState<string[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const fail = (e: Error) => setFailed(e.message);

  const advance = (knownNow: string[]) => (isOver(items, at + 1, knownNow) ? onFinished(tallyOf(items, knownNow, 0)) : setAt(at + 1));
  const markKnown = (id: string) =>
    api.skip(id, now).then(() => {
      setKnown([...known, id]);
      advance([...known, id]);
    }, fail);
  const passed = (answers: QuizAnswer[]) => api.complete({ answers, now }).then((n) => onFinished(tallyOf(items, known, n)), fail);

  const item = items[at];
  if (!item) return <Quiz prompts={quizOf(items, known)} preferences={batch.preferences} failed={failed} water={HIGH_WATER} onPassed={(a) => void passed(a)} />;
  return (
    <LessonCard
      key={item.lesson.studyItemId}
      lesson={item.lesson}
      last={at === items.length - 1}
      water={batchWater(metShare(at, items.length))}
      count={
        <>
          {failed && <p role="alert">{failed}</p>}
          <p className="session-count muted small">
            <SessionCount at={at + 1} of={items.length} />
          </p>
        </>
      }
      onNext={() => advance(known)}
      onKnown={() => void markKnown(item.lesson.studyItemId)}
    />
  );
};
