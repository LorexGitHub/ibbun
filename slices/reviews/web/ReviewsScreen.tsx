import { useCallback, useEffect, useState, type ReactNode } from "react";
import { levelQuery, Loading, Screen, useLevelFilter } from "@ibbun/ui";
import { StudyItemId, type JlptLevel } from "@ibbun/shared";
import { DueResponse, SubmitResponse, type AnswerKind, type ReviewPrompt, type SubmitRequest } from "../contract.ts";
import { WrapUp, type LoadWrapUp, type Miss } from "../wrap-up/WrapUp.tsx";
import { clearUntil, doorsAfter, tallied, type Tally } from "./ending.ts";
import { call, postJson, useLoaded } from "./http.ts";
import type { Submit } from "./ReviewCard.tsx";
import { Run } from "./Run.tsx";
import "./reviews.css";

export const loadDue = async (level?: JlptLevel): Promise<DueResponse> => DueResponse.parse(await call(`/due${levelQuery(level)}`));

export const loadGhosts = async (): Promise<DueResponse> => DueResponse.parse(await call("/ghosts"));

export const loadWrapUp: LoadWrapUp = async (studyItemId, asked) =>
  DueResponse.parse(await call(`/wrap-up/${studyItemId}?${new URLSearchParams(asked.map((a) => ["asked", a]))}`));

export const submitAnswer: Submit = async (request: SubmitRequest) =>
  SubmitResponse.parse(await postJson("/answer", request));

/** The same submit, recording every answer as this kind of Review. */
const asKind = (submit: Submit, kind: AnswerKind): Submit => (request) => submit({ ...request, kind });

type Phase = "reviews" | "wrap-up" | "ghosts" | "done";

/** Ghosts: the exact Examples missed in an earlier session, asked once more. They never change Mastery. */
const Ghosts = ({ load, submit, onFinish }: { load: () => Promise<DueResponse>; submit: Submit; onFinish: () => void }) => {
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

/** The end of the screen at low tide, nothing left: one line of fact in the sky, its doors in the seabed. A session that asked nothing says until when it is clear. */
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
  submit?: Submit;
  wrapUp?: LoadWrapUp;
  ghosts?: () => Promise<DueResponse>;
};

const LIVE = { load: loadDue, submit: submitAnswer, wrapUp: loadWrapUp, ghosts: loadGhosts };

const missOf = (prompt: ReviewPrompt): Miss => ({ studyItemId: StudyItemId.parse(prompt.studyItemId), asked: [prompt.exampleId] });

/** The review session at the level the Level filter names. Another level is another session, started from its beginning. */
export const ReviewsScreen = (props: Loaders) => {
  const level = useLevelFilter();
  return <Session key={level ?? "all"} level={level} {...props} />;
};

/** Due Reviews, then a Wrap-Up of every miss, then any Ghosts. */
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
  // The header names the session, so the h1 is only for structure. No wrapper: kit.css lays a Screen out only as a direct child of the stage.
  return (
    <>
      <h1 className="visually-hidden">Reviews</h1>
      {steps[at]}
    </>
  );
};
