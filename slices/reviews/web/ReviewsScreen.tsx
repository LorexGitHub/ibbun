import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { OpenedAt } from "@ibbun/slice";
import { levelIn, levelQuery, Loading, useHome, useLevelFilter } from "@ibbun/ui";
import type { JlptLevel } from "@ibbun/shared";
import { DueResponse, SubmitResponse, type AnswerKind, type ReviewPrompt, type SubmitRequest } from "../contract.ts";
import { WrapUp, type LoadWrapUp, type Miss } from "../wrap-up/WrapUp.tsx";
import type { Outcome } from "./ending.ts";
import { Ending } from "./SessionEnd.tsx";
import { parsed } from "../parse.ts";
import { useBegin } from "./begin.ts";
import { FaceDownProvider } from "./face-down.tsx";
import { BASE, call, postJson, useLoaded } from "./http.ts";
import type { Submit } from "./ReviewCard.tsx";
import { Run } from "./Run.tsx";
import "./reviews.css";
import { message, t } from "./words.ts";

const duePath = (level?: JlptLevel) => `/due${levelQuery(level)}`;

export const openingReads = ({ search }: OpenedAt) => [BASE + duePath(levelIn(search))];

export const loadDue = async (level?: JlptLevel): Promise<DueResponse> => parsed(DueResponse, await call(duePath(level)));

export const loadGhosts = async (): Promise<DueResponse> => parsed(DueResponse, await call("/ghosts"));

export const loadWrapUp: LoadWrapUp = async (studyItemId, asked) =>
  parsed(DueResponse, await call(`/wrap-up/${studyItemId}?${new URLSearchParams(asked.map((a) => ["asked", a]))}`));

export type SubmitAs = (request: SubmitRequest) => Promise<SubmitResponse>;

export const submitAnswer: SubmitAs = async (request: SubmitRequest) =>
  parsed(SubmitResponse, await postJson("/answer", request));

const asKind = (submit: SubmitAs, kind: AnswerKind): Submit => (request) => submit({ ...request, kind });

type Phase = "reviews" | "wrap-up" | "ghosts" | "done";

const Ghosts = ({ load, submit, onFinish }: { load: () => Promise<DueResponse>; submit: SubmitAs; onFinish: () => void }) => {
  const [ghosts, setGhosts] = useState<DueResponse | null>(null);
  useEffect(() => {
    load().then(
      (loaded) => (loaded.reviews.length ? setGhosts(loaded) : onFinish()),
      () => onFinish(),
    );
  }, [load]);
  if (!ghosts) return <div className="mat-screen" />;
  const title = <h2>{t("Ghosts")}</h2>;
  return <Run prompts={ghosts.reviews} preferences={ghosts.preferences} submit={asKind(submit, "ghost")} title={title} onFinish={onFinish} />;
};

const Waiting = ({ children }: { children: ReactNode }) => <div className="mat-screen review-waiting">{children}</div>;

type Loaders = {
  load?: (level?: JlptLevel) => Promise<DueResponse>;
  submit?: SubmitAs;
  wrapUp?: LoadWrapUp;
  ghosts?: () => Promise<DueResponse>;
};

const LIVE = { load: loadDue, submit: submitAnswer, wrapUp: loadWrapUp, ghosts: loadGhosts };

const missOf = (prompt: ReviewPrompt): Miss => ({ studyItemId: prompt.studyItemId, asked: [prompt.exampleId], answer: prompt.answer });

const outcomeOf = ({ studyItemId, cards }: ReviewPrompt, { passed }: SubmitResponse): Outcome[] =>
  cards.flatMap((card) => (card.studyItemId === studyItemId ? [{ studyItemId, pattern: card.pattern, passed }] : []));

export const ReviewsScreen = (props: Loaders) => {
  const level = useLevelFilter();
  return <Session key={level ?? "all"} level={level} {...props} />;
};

const Session = ({ level, ...props }: Loaders & { level: JlptLevel | undefined }) => {
  const loaders = { ...LIVE, ...props };
  const { resting, beside, waiting } = useHome();
  const begin = useBegin();
  const submit: SubmitAs = (request) => {
    begin();
    return loaders.submit(request);
  };
  const load = useCallback(() => loaders.load(level), [loaders.load, level]);
  const { data: due, failed } = useLoaded(load);
  const [phase, setPhase] = useState<Phase>("reviews");
  const [misses, setMisses] = useState<Miss[]>([]);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);

  useEffect(() => {
    if (due) waiting({ "/": due.reviews.length });
  }, [due, waiting]);

  if (failed) return <Waiting><p role="alert">{message(failed)}</p>{beside}</Waiting>;
  if (!due) return <Waiting><Loading /></Waiting>;
  const next = (to: Phase) => () => setPhase(to);
  const at = phase === "reviews" && due.reviews.length === 0 ? "wrap-up" : phase;
  const steps: Record<Phase, ReactNode> = {
    reviews: (
      <Run
        prompts={due.reviews}
        preferences={due.preferences}
        submit={asKind(submit, "srs")}
        onResult={(prompt, result) => {
          setOutcomes((now) => [...now, ...outcomeOf(prompt, result)]);
          if (!result.passed) setMisses((now) => [...now, missOf(prompt)]);
        }}
        onFinish={next("wrap-up")}
      />
    ),
    "wrap-up": <WrapUp misses={misses} load={loaders.wrapUp} submit={asKind(submit, "wrap-up")} onFinish={next("ghosts")} />,
    ghosts: <Ghosts load={loaders.ghosts} submit={submit} onFinish={next("done")} />,
    done: <Ending outcomes={outcomes} nextDue={due.nextDue} limitReached={due.limitReached} />,
  };
  return (
    <FaceDownProvider>
      {!resting && <h1 className="visually-hidden">{t("Reviews")}</h1>}
      {steps[at]}
    </FaceDownProvider>
  );
};
