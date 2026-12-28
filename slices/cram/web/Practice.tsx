import { useEffect, useRef, useState, type ReactNode } from "react";
import type { StudyItemId } from "@ibbun/shared";
import { Button, Loading } from "@ibbun/ui";
import type { Question } from "../contract.ts";
import type { Choice } from "./choice.ts";
import type { CramClient, Result } from "./client.ts";
import { PracticeEnd, type Outcome } from "./PracticeEnd.tsx";
import { QuestionCard } from "./QuestionCard.tsx";

type Reply = { at: number; result: Result<Question> };

const useAsked = (client: CramClient) => {
  const asked = useRef(new Map<StudyItemId, Promise<Result<Question>>>());
  return {
    ask: ({ id }: Choice) => {
      const answer = asked.current.get(id) ?? client.question(id);
      asked.current.set(id, answer);
      return answer;
    },
    forget: ({ id }: Choice) => void asked.current.delete(id),
  };
};

const useQuestion = (items: Choice[], at: number, client: CramClient, onNone: (item: Choice) => void) => {
  const { ask, forget } = useAsked(client);
  const [tries, setTries] = useState(0);
  const [reply, setReply] = useState<Reply | null>(null);

  useEffect(() => {
    const [item, following] = items.slice(at);
    if (!item) return;
    let current = true;
    void ask(item).then((result) => {
      if (!current) return;
      if (!result.ok && result.status === 404) return onNone(item);
      if (!result.ok) forget(item);
      setReply({ at, result });
    });
    if (following) void ask(following);
    return () => void (current = false);
  }, [at, tries]);

  const retry = () => {
    setReply(null);
    setTries((n) => n + 1);
  };
  return { result: reply?.at === at ? reply.result : null, retry };
};

const patternIn = ({ cards, studyItemId }: Question) => cards.find((c) => c.studyItemId === studyItemId)!.pattern;

const Waiting = ({ children }: { children: ReactNode }) => <div className="mat-screen cram-waiting">{children}</div>;

const Failed = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <Waiting>
    <p role="alert">{message}</p>
    <Button variant="primary" hotkey="Enter" onClick={onRetry}>
      Try again
    </Button>
  </Waiting>
);

type Props = { items: Choice[]; client: CramClient; onMore: (practised: Choice[]) => void };

const Run = ({ items, client, onMore }: Props) => {
  const [at, setAt] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [skipped, setSkipped] = useState<Choice["pattern"][]>([]);
  const [down, setDown] = useState(false);
  const { result, retry } = useQuestion(items, at, client, (item) => {
    setSkipped((now) => [...now, item.pattern]);
    setAt((n) => n + 1);
  });

  if (at === items.length) return <PracticeEnd outcomes={outcomes} skipped={skipped} onMore={() => onMore(outcomes.map(({ id, pattern }) => ({ id, pattern })))} />;
  if (!result) return <Waiting><Loading status /></Waiting>;
  if (!result.ok) return <Failed message={result.message} onRetry={retry} />;
  const question = result.data;
  const next = (passed: boolean) => {
    setOutcomes((now) => [...now, { id: question.studyItemId, pattern: patternIn(question), passed }]);
    setAt((n) => n + 1);
  };
  return <QuestionCard key={at} question={question} client={client} left={items.length - at} progress={at / items.length} down={down} onTurn={() => setDown((now) => !now)} onNext={next} />;
};

export const Practice = (props: Props) => (
  <>
    <h1 className="visually-hidden">Cram</h1>
    <Run {...props} />
  </>
);
