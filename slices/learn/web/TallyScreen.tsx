import { useState } from "react";
import { Button, buttonClass, TableScreen } from "@ibbun/ui";
import { isShowcase, SHOWCASE_NO_TEXTS } from "@ibbun/shared";
import type { Batch, NextText, State, StoryStart } from "../contract.ts";
import type { Tally } from "./batch-view.ts";
import { BATCH_TEXT_LIMIT_24H } from "../contract.ts";
import { CardList } from "./CardList.tsx";
import type { LearnApi } from "./learn-client.ts";
import { ReadingStep } from "./ReadingStep.tsx";

// @ts-ignore the root typecheck has no Vite types
const showcase = () => isShowcase(import.meta.env.VITE_SHOWCASE);

const LIMIT_NOTE = `You had ${BATCH_TEXT_LIMIT_24H} stories in the last 24 hours, so these cards get none.`;

const NextStory = ({ next, limited }: { next?: NextText; limited: boolean }) => (
  <>
    {limited && <p role="status">{LIMIT_NOTE}</p>}
    <p>{next ? `Next story: ${Math.min(next.done, next.every)} / ${next.every} batches` : "Counting your batches toward the next story."}</p>
  </>
);

type Props = { tally: Tally; next?: NextText; limited?: boolean; onMore?: () => void };

export const TallyScreen = ({ tally, next, limited = false, onMore }: Props) => (
  <TableScreen
    panel={
      <div className="learn-actions">
        <a className={buttonClass()} href="/">
          Back to Today
        </a>
        <Button variant="primary" hotkey="Enter" disabled={!onMore} onClick={onMore}>
          Keep going
        </Button>
      </div>
    }
  >
    <section className="learn-start">
      <h1>{tally.learned} learned</h1>
      <p>{tally.learned > 0 ? "They come back in Reviews, each in a sentence." : "You marked every card as Known."}</p>
      <CardList label="This batch" cards={tally.items.map((item) => ({ ...item, note: item.known ? "Known" : "Learned" }))} />
      {showcase() ? <p role="status">{SHOWCASE_NO_TEXTS}</p> : <NextStory next={next} limited={limited} />}
    </section>
  </TableScreen>
);

type EndingProps = { tally: Tally; story: StoryStart; loaded: { state: State; batch: Batch } | null; api: LearnApi; onMore: (batch: Batch) => void };

export const Ending = ({ tally, story, loaded, api, onMore }: EndingProps) => {
  const [reading, setReading] = useState(story.status === "writing");
  if (reading && story.status === "writing") {
    return <ReadingStep api={api} cards={story.cards.map(({ studyItemId, pattern }) => ({ id: studyItemId, pattern }))} onDone={() => setReading(false)} />;
  }
  return <TallyScreen tally={tally} next={loaded?.state.nextText} limited={story.status === "limit"} onMore={loaded ? () => onMore(loaded.batch) : undefined} />;
};
