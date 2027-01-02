import { useState } from "react";
import type { Batch, QuizAnswer, StoryStart } from "../contract.ts";
import { isOver, quizOf, tallyOf, type Tally } from "./batch-view.ts";
import type { LearnApi } from "./learn-client.ts";
import { LessonCard } from "./LessonCard.tsx";
import { Quiz } from "./Quiz.tsx";
import { message } from "./words.ts";

export const Session = ({ batch, api, now, onFinished }: { batch: Batch; api: LearnApi; now: boolean; onFinished: (tally: Tally, story: StoryStart) => void }) => {
  const { items } = batch;
  const [at, setAt] = useState(0);
  const [known, setKnown] = useState<string[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const fail = (e: Error) => setFailed(e.message);

  const advance = (knownNow: string[]) => (isOver(items, at + 1, knownNow) ? onFinished(tallyOf(items, knownNow, 0), { status: "counting" }) : setAt(at + 1));
  const markKnown = (id: string) =>
    api.skip(id, now).then(() => {
      setKnown([...known, id]);
      advance([...known, id]);
    }, fail);
  const passed = (answers: QuizAnswer[]) => {
    setSending(true);
    return api
      .complete({ answers, now })
      .then(({ recorded, story }) => onFinished(tallyOf(items, known, recorded), story), fail)
      .finally(() => setSending(false));
  };

  const item = items[at];
  if (!item) return <Quiz prompts={quizOf(items, known)} preferences={batch.preferences} failed={failed} sending={sending} onPassed={(a) => void passed(a)} />;
  return (
    <LessonCard
      key={item.lesson.studyItemId}
      lesson={item.lesson}
      at={at + 1}
      of={items.length}
      toTake={at === items.length - 1 ? quizOf(items, known).length : null}
      alert={failed && <p role="alert">{message(failed)}</p>}
      onNext={() => advance(known)}
      onKnown={() => void markKnown(item.lesson.studyItemId)}
    />
  );
};
