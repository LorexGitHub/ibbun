import { useCallback, useEffect, useState, type ReactNode } from "react";
import { levelQuery, Loading, Screen, useLevelFilter } from "@ibbun/ui";
import type { JlptLevel } from "@ibbun/shared";
import { DueResponse, SubmitResponse, type AnswerKind, type ReviewPrompt, type SubmitRequest } from "../contract.ts";
import { WrapUp, type LoadWrapUp, type Miss } from "../wrap-up/WrapUp.tsx";
import { clearUntil, doorsAfter, tallied, type Tally } from "./ending.ts";
import { parsed } from "../parse.ts";
import { call, postJson, useLoaded } from "./http.ts";
import type { Submit } from "./ReviewCard.tsx";
import { Run } from "./Run.tsx";
import "./reviews.css";

export const loadDue = async (level?: JlptLevel): Promise<DueResponse> => parsed(DueResponse, await call(`/due${levelQuery(level)}`));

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
  if (!ghosts) return null;
  const title = (
    <>
      <h2>Ghosts</h2>
      <p className="muted">Missed in an earlier session. These do not change your Mastery.</p>
    </>
  );
  return <Run prompts={ghosts.reviews} preferences={ghosts.preferences} submit={asKind(submit, "ghost")} title={title} onFinish={onFinish} />;
};

const Ending = ({ tally, lapses, nextDue }: { tally: Tally; lapses: string[]; nextDue: DueResponse["nextDue"] }) => {
  const fact = tally.done ? `${tally.done} done, ${tally.right} right` : clearUntil(nextDue, new Date());
  return (
    <Screen
      water={{ low: 0.36, high: 0.56, at: 0 }}
      sky={
        <section className="ending">
          <h2>{tally.done ? "Session complete." : "No Reviews are due."}</h2>
          {fact && <p className="ending-fact">{fact}</p>}
        </section>
      }
      seabed={
        <nav aria-label="Where next" className="doors">
          {doorsAfter(lapses).map((door) => (
            <a key={door.href} className="door" href={door.href}>
              <strong>{door.label}</strong>
              <span>{door.note}</span>
            </a>
          ))}
        </nav>
      }
    />
  );
};

type Loaders = {
  load?: (level?: JlptLevel) => Promise<DueResponse>;
  submit?: SubmitAs;
  wrapUp?: LoadWrapUp;
  ghosts?: () => Promise<DueResponse>;
};

const LIVE = { load: loadDue, submit: submitAnswer, wrapUp: loadWrapUp, ghosts: loadGhosts };

const missOf = (prompt: ReviewPrompt): Miss => ({ studyItemId: prompt.studyItemId, asked: [prompt.exampleId] });

export const ReviewsScreen = (props: Loaders) => {
  const level = useLevelFilter();
  return <Session key={level ?? "all"} level={level} {...props} />;
};

const Session = ({ level, ...props }: Loaders & { level: JlptLevel | undefined }) => {
  const loaders = { ...LIVE, ...props };
  const load = useCallback(() => loaders.load(level), [loaders.load, level]);
  const { data: due, failed } = useLoaded(load);
  const [phase, setPhase] = useState<Phase>("reviews");
  const [misses, setMisses] = useState<Miss[]>([]);
  const [tally, setTally] = useState<Tally>({ done: 0, right: 0 });

  if (failed) return <p role="alert">{failed}</p>;
  if (!due) return <Loading />;
  const next = (to: Phase) => () => setPhase(to);
  const at = phase === "reviews" && due.reviews.length === 0 ? "wrap-up" : phase;
  const steps: Record<Phase, ReactNode> = {
    reviews: (
      <Run
        prompts={due.reviews}
        preferences={due.preferences}
        submit={asKind(loaders.submit, "srs")}
        onResult={(prompt, result) => {
          setTally((now) => tallied(now, result.passed));
          if (!result.passed) setMisses((now) => [...now, missOf(prompt)]);
        }}
        onFinish={next("wrap-up")}
      />
    ),
    "wrap-up": <WrapUp misses={misses} load={loaders.wrapUp} submit={asKind(loaders.submit, "wrap-up")} onFinish={next("ghosts")} />,
    ghosts: <Ghosts load={loaders.ghosts} submit={loaders.submit} onFinish={next("done")} />,
    done: <Ending tally={tally} lapses={misses.map((m) => m.studyItemId)} nextDue={due.nextDue} />,
  };
  return (
    <>
      <h1 className="visually-hidden">Reviews</h1>
      {steps[at]}
    </>
  );
};
