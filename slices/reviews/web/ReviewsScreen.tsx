import { useCallback, useEffect, useState, type ReactNode } from "react";
import { levelQuery, Loading, Mat, MatScreen, useHome, useLevelFilter } from "@ibbun/ui";
import type { JlptLevel } from "@ibbun/shared";
import { DueResponse, SubmitResponse, type AnswerKind, type GrabCard, type ReviewPrompt, type SubmitRequest } from "../contract.ts";
import { WrapUp, type LoadWrapUp, type Miss } from "../wrap-up/WrapUp.tsx";
import { clearUntil, doorsAfter, tallied, type Tally } from "./ending.ts";
import { parsed } from "../parse.ts";
import { useBegin } from "./begin.ts";
import { FaceDownProvider } from "./face-down.tsx";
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

const MAT_PLACES = 8;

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
      <p>Missed in an earlier session. These do not change your Mastery.</p>
    </>
  );
  return <Run prompts={ghosts.reviews} preferences={ghosts.preferences} submit={asKind(submit, "ghost")} title={title} onFinish={onFinish} />;
};

const factOf = (tally: Tally, nextDue: DueResponse["nextDue"], atHome: boolean) => {
  if (tally.done) return `${tally.done} done, ${tally.right} right`;
  return clearUntil(nextDue, new Date()) ?? (atHome && "Learn a batch and its Reviews will come due here.");
};

const Ending = ({ tally, missed, nextDue }: { tally: Tally; missed: GrabCard[]; nextDue: DueResponse["nextDue"] }) => {
  const { beside } = useHome();
  const fact = factOf(tally, nextDue, beside !== null);
  return (
    <MatScreen
      heading={
        missed.length > 0 && (
          <>
            <h2>Missed</h2>
            <p>They come back in a few hours.</p>
          </>
        )
      }
      sentence={
        <section className="ending">
          <h2>{tally.done ? "Session complete." : "No Reviews are due."}</h2>
          {fact && <p className="ending-fact">{fact}</p>}
        </section>
      }
      mat={<Mat cards={missed.slice(0, MAT_PLACES).map(({ studyItemId, pattern }) => ({ id: studyItemId, pattern }))} />}
      panel={
        beside ?? (
          <nav aria-label="Where next" className="doors">
            {doorsAfter(missed.map((card) => card.studyItemId)).map((door) => (
              <a key={door.href} className="door" href={door.href}>
                <strong>{door.label}</strong>
                <span>{door.note}</span>
              </a>
            ))}
          </nav>
        )
      }
    />
  );
};

const Waiting = ({ children }: { children: ReactNode }) => <div className="review-waiting">{children}</div>;

type Loaders = {
  load?: (level?: JlptLevel) => Promise<DueResponse>;
  submit?: SubmitAs;
  wrapUp?: LoadWrapUp;
  ghosts?: () => Promise<DueResponse>;
};

const LIVE = { load: loadDue, submit: submitAnswer, wrapUp: loadWrapUp, ghosts: loadGhosts };

const missOf = (prompt: ReviewPrompt): Miss => ({ studyItemId: prompt.studyItemId, asked: [prompt.exampleId], answer: prompt.answer });

const cardOf = (prompt: ReviewPrompt): GrabCard[] => prompt.cards.filter((card) => card.studyItemId === prompt.studyItemId);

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
  const [missed, setMissed] = useState<GrabCard[]>([]);
  const [tally, setTally] = useState<Tally>({ done: 0, right: 0 });

  useEffect(() => {
    if (due) waiting({ "/": due.reviews.length });
  }, [due, waiting]);

  if (failed) return <Waiting><p role="alert">{failed}</p>{beside}</Waiting>;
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
          setTally((now) => tallied(now, result.passed));
          if (result.passed) return;
          setMisses((now) => [...now, missOf(prompt)]);
          setMissed((now) => [...now, ...cardOf(prompt)]);
        }}
        onFinish={next("wrap-up")}
      />
    ),
    "wrap-up": <WrapUp misses={misses} load={loaders.wrapUp} submit={asKind(submit, "wrap-up")} onFinish={next("ghosts")} />,
    ghosts: <Ghosts load={loaders.ghosts} submit={submit} onFinish={next("done")} />,
    done: <Ending tally={tally} missed={missed} nextDue={due.nextDue} />,
  };
  return (
    <FaceDownProvider>
      {!resting && <h1 className="visually-hidden">Reviews</h1>}
      {steps[at]}
    </FaceDownProvider>
  );
};
