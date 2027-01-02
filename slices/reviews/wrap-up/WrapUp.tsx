import { useEffect, useState } from "react";
import type { StudyItemId } from "@ibbun/shared";
import type { AnswerMode, DueResponse, ReviewPrompt, SubmitResponse } from "../contract.ts";
import { ReviewCard, type Submit } from "../web/ReviewCard.tsx";
import { message, t } from "../web/words.ts";


export type Miss = { studyItemId: StudyItemId; asked: string[]; answer: AnswerMode };

export type LoadWrapUp = (studyItemId: StudyItemId, asked: string[]) => Promise<DueResponse>;

export const afterAnswer = (queue: Miss[], exampleId: string, passed: boolean): Miss[] => {
  const [head, ...rest] = queue;
  return passed || !head ? rest : [...rest, { ...head, asked: [...head.asked, exampleId] }];
};

export const WrapUp = ({ misses, load, submit, onFinish }: { misses: Miss[]; load: LoadWrapUp; submit: Submit; onFinish: () => void }) => {
  const [queue, setQueue] = useState(misses);
  const [asking, setAsking] = useState<{ prompt: ReviewPrompt; preferences: DueResponse["preferences"] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const head = queue[0];

  useEffect(() => {
    if (!head) return onFinish();
    setAsking(null);
    load(head.studyItemId, head.asked).then(
      ({ reviews, preferences }) => (reviews[0] ? setAsking({ prompt: { ...reviews[0], answer: head.answer }, preferences }) : setQueue((now) => now.slice(1))),
      (e: Error) => setFailed(e.message),
    );
  }, [head]);

  if (failed) return <div className="mat-screen review-waiting"><p role="alert">{message(failed)}</p></div>;
  if (!head || !asking) return <div className="mat-screen" />;
  const answered = ({ passed }: SubmitResponse) => setQueue((now) => afterAnswer(now, asking.prompt.exampleId, passed));
  const title = (
    <>
      <h2>{t("Wrap-Up")}</h2>
      <p>{t("{n} left.", { n: queue.length })}</p>
    </>
  );
  return (
    <ReviewCard key={asking.prompt.exampleId + queue.length} prompt={asking.prompt} preferences={asking.preferences} submit={submit} title={title} onDone={answered} />
  );
};
