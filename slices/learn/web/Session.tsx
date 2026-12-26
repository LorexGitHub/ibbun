import { useState } from "react";
import { SessionCount } from "@ibbun/ui";
import type { Batch, QuizAnswer, StoryStart } from "../contract.ts";
import { isOver, quizOf, tallyOf, type Tally } from "./batch-view.ts";
import type { LearnApi } from "./learn-client.ts";
import { LessonCard } from "./LessonCard.tsx";
import { Quiz } from "./Quiz.tsx";

export const Session = ({ batch, api, now, onFinished }: { batch: Batch; api: LearnApi; now: boolean; onFinished: (tally: Tally, story: StoryStart) => void }) => {
  const { items } = batch;
  const [at, setAt] = useState(0);
  const [known, setKnown] = useState<string[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const fail = (e: Error) => setFailed(e.message);

  const advance = (knownNow: string[]) => (isOver(items, at + 1, knownNow) ? onFinished(tallyOf(items, knownNow, 0), { status: "counting" }) : setAt(at + 1));
  const markKnown = (id: string) =>
    api.skip(id, now).then(() => {
      setKnown([...known, id]);
      advance([...known, id]);
    }, fail);
  const passed = (answers: QuizAnswer[]) => api.complete({ answers, now }).then(({ recorded, story }) => onFinished(tallyOf(items, known, recorded), story), fail);

  const item = items[at];
  if (!item) return <Quiz prompts={quizOf(items, known)} preferences={batch.preferences} failed={failed} onPassed={(a) => void passed(a)} />;
  return (
    <LessonCard
      key={item.lesson.studyItemId}
      lesson={item.lesson}
      last={at === items.length - 1}
      count={
        <>
          {failed && <p role="alert">{failed}</p>}
          <SessionCount at={at + 1} of={items.length} />
        </>
      }
      onNext={() => advance(known)}
      onKnown={() => void markKnown(item.lesson.studyItemId)}
    />
  );
};
