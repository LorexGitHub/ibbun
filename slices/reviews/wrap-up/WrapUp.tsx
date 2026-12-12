import { useEffect, useState } from "react";
import type { StudyItemId } from "@ibbun/shared";
import type { DueResponse, ReviewPrompt, SubmitResponse } from "../contract.ts";
import { ReviewCard, type Submit } from "../web/ReviewCard.tsx";

export type Miss = { studyItemId: StudyItemId; asked: string[] };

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
      ({ reviews, preferences }) => (reviews[0] ? setAsking({ prompt: reviews[0], preferences }) : setQueue((now) => now.slice(1))),
      (e: Error) => setFailed(e.message),
    );
  }, [head]);

  if (failed) return <p role="alert">{failed}</p>;
  if (!head || !asking) return null;
  const answered = ({ passed }: SubmitResponse) => setQueue((now) => afterAnswer(now, asking.prompt.exampleId, passed));
  const title = (
    <>
      <h2>Wrap-Up</h2>
      <p className="muted">Missed earlier. Answer it again; only your first answer counted.</p>
    </>
  );
  // why: a miss goes back in the queue, so only a right answer leaves one fewer
  const count = { of: misses.length, left: (result: SubmitResponse | null) => queue.length - (result?.passed ? 1 : 0) };
  return (
    <ReviewCard key={asking.prompt.exampleId + queue.length} prompt={asking.prompt} preferences={asking.preferences} submit={submit} count={count} title={title} onDone={answered} />
  );
};
