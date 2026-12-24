import { useState } from "react";
import { Button, Furigana, Mat, MatScreen, TableScreen } from "@ibbun/ui";
import { BATCH_TEXT_WAIT_MS, type LookupView, type Run, type SentenceView, type TextView } from "../contract.ts";
import type { Face } from "./batch-view.ts";
import type { LearnApi } from "./learn-client.ts";
import { useBatchText, type Waited } from "./use-batch-text.ts";

const POLL_MS = 1_000;
const MAT_PLACES = 8;

type WordId = NonNullable<Run["wordId"]>;

const RunView = ({ run, onTap }: { run: Run; onTap: (wordId: WordId) => void }) => {
  const text = <Furigana segments={[{ text: run.text, ...(run.reading && { reading: run.reading }) }]} />;
  if (!run.wordId) return text;
  const wordId = run.wordId;
  return (
    <button type="button" data-highlight={run.highlight === null ? "none" : run.highlight} onClick={() => onTap(wordId)}>
      {text}
    </button>
  );
};

const SentenceRow = ({ sentence, onTap }: { sentence: SentenceView; onTap: (wordId: WordId) => void }) => {
  const [shown, setShown] = useState(false);
  return (
    <li>
      <span className="story-ja" lang="ja">
        {sentence.runs.map((run, i) => (
          <RunView key={i} run={run} onTap={onTap} />
        ))}
      </span>{" "}
      {sentence.translation !== null && (shown ? <em>{sentence.translation}</em> : <Button onClick={() => setShown(true)}>Show translation</Button>)}
    </li>
  );
};

const Lookup = ({ lookup }: { lookup: LookupView }) => (
  <aside role="status" aria-label="Lookup" className="story-lookup">
    <strong lang="ja">{lookup.label}</strong>
    {lookup.reading && <span lang="ja"> {lookup.reading}</span>}
    <p>{lookup.meanings.join("; ")}</p>
  </aside>
);

const Story = ({ api, text, onRead, onSkip }: { api: LearnApi; text: TextView; onRead: () => void; onSkip: () => void }) => {
  const [lookup, setLookup] = useState<LookupView | null>(null);
  return (
    <TableScreen
      panel={
        <>
          {lookup && <Lookup lookup={lookup} />}
          <div className="learn-actions">
            <Button onClick={onSkip}>Skip reading</Button>
            <Button variant="primary" onClick={onRead}>
              Done
            </Button>
          </div>
        </>
      }
    >
      <article className="story">
        <h1 lang="ja">{text.title}</h1>
        <ol>
          {text.sentences.map((s) => (
            <SentenceRow key={s.id} sentence={s} onTap={(id) => void api.lookUp(id).then(setLookup)} />
          ))}
        </ol>
      </article>
    </TableScreen>
  );
};

const STEPS = [
  { status: "writing", label: "Writing it with your new cards" },
  { status: "checking", label: "Checking it" },
] as const;

const Steps = ({ status }: { status: Waited["status"] }) => (
  <ol className="writing-steps">
    {STEPS.map((step) => (
      <li key={step.status} aria-current={step.status === status ? "step" : undefined}>
        {step.label}
      </li>
    ))}
  </ol>
);

const Late = () => (
  <p role="status">
    It is taking longer than usual. It waits for you on Today and in <a href="/reading">Reading</a>.
  </p>
);

const Writing = ({ status, cards, onSkip }: { status: Waited["status"]; cards: Face[]; onSkip: () => void }) => {
  const late = status === "late";
  return (
    <MatScreen
      sentence={
        <section className="writing">
          <h1>Your story is being written</h1>
          {late ? <Late /> : <Steps status={status} />}
        </section>
      }
      mat={<Mat cards={cards.slice(0, MAT_PLACES)} />}
      panel={
        <div className="learn-actions">
          <Button variant={late ? "primary" : "secondary"} onClick={onSkip}>
            {late ? "Go on" : "Skip reading"}
          </Button>
        </div>
      }
    />
  );
};

type Props = { api: LearnApi; cards: Face[]; onDone: () => void; waitMs?: number; pollMs?: number };

export const ReadingStep = ({ api, cards, onDone, waitMs = BATCH_TEXT_WAIT_MS, pollMs = POLL_MS }: Props) => {
  const waited = useBatchText(api, cards.map((card) => card.id), waitMs, pollMs);
  if (waited.status !== "ready") return <Writing status={waited.status} cards={cards} onSkip={onDone} />;
  return <Story api={api} text={waited.text} onSkip={onDone} onRead={() => void api.markRead(waited.textId).then(onDone, () => onDone())} />;
};
