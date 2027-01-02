import { useState } from "react";
import { Button, buttonClass, TableScreen } from "@ibbun/ui";
import { SHOWCASE_NO_STORIES, type Stories } from "@ibbun/shared";
import type { Batch, NextText, State, StoryStart } from "../contract.ts";
import type { Tally } from "./batch-view.ts";
import { BATCH_TEXT_LIMIT_24H } from "../contract.ts";
import { CardList } from "./CardList.tsx";
import type { LearnApi } from "./learn-client.ts";
import { ReadingStep } from "./ReadingStep.tsx";
import { message, t } from "./words.ts";

const NextStory = ({ next, limited }: { next?: NextText; limited: boolean }) => (
  <>
    {limited && <p role="status">{t("You had {n} stories in the last 24 hours, so these cards get none.", { n: BATCH_TEXT_LIMIT_24H })}</p>}
    <p>{next ? t("Next story: {done} / {every} batches", { done: Math.min(next.done, next.every), every: next.every }) : t("Counting your batches toward the next story.")}</p>
  </>
);

type Props = { tally: Tally; next?: NextText; stories?: Stories; limited?: boolean; onMore?: () => void };

export const TallyScreen = ({ tally, next, stories = "on", limited = false, onMore }: Props) => (
  <TableScreen
    panel={
      <div className="learn-actions">
        <a className={buttonClass()} href="/">
          {t("Back to Today")}
        </a>
        <Button variant="primary" hotkey="Enter" disabled={!onMore} onClick={onMore}>
          {t("Keep going")}
        </Button>
      </div>
    }
  >
    <section className="learn-start learn-tally">
      <h1>{t("{n} learned", { n: tally.learned })}</h1>
      {tally.learned === 0 && <p>{t("You marked every card as Known.")}</p>}
      <CardList label={t("This batch")} cards={tally.items.map((item) => ({ ...item, note: item.known ? t("Known") : t("Learned") }))} />
      {stories === "on" ? <NextStory next={next} limited={limited} /> : <p role="status">{message(SHOWCASE_NO_STORIES[stories])}</p>}
    </section>
  </TableScreen>
);

type EndingProps = { tally: Tally; story: StoryStart; loaded: { state: State; batch: Batch } | null; api: LearnApi; onMore: (batch: Batch) => void };

export const Ending = ({ tally, story, loaded, api, onMore }: EndingProps) => {
  const [reading, setReading] = useState(story.status === "writing");
  if (reading && story.status === "writing") {
    return <ReadingStep api={api} cards={story.cards} onDone={() => setReading(false)} />;
  }
  return <TallyScreen tally={tally} next={loaded?.state.nextText} stories={loaded?.state.stories} limited={story.status === "limit"} onMore={loaded ? () => onMore(loaded.batch) : undefined} />;
};
