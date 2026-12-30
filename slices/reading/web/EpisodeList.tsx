import { useEffect } from "react";
import { Link } from "react-router";
import { buttonClass, ReadingCard, State, TableScreen, useHome } from "@ibbun/ui";
import { SHOWCASE_NO_STORIES, type Stories } from "@ibbun/shared";
import type { EpisodeLists, Lead, LevelledEpisode, TextLevel } from "../contract.ts";
import "./reading.css";

const levelName = (level: TextLevel) => (level === "unlevelled" ? "Unlevelled" : level);

export const episodeNote = ({ episode, level }: Pick<LevelledEpisode, "episode" | "level">) => `Episode ${episode}, ${levelName(level)}`;

export const textPath = ({ id }: Pick<LevelledEpisode, "id">) => `/reading/texts/${id}`;

const LeadStory = ({ story, lead }: { story: LevelledEpisode; lead: Lead }) => (
  <Link className="story-lead" to={textPath(story)} aria-labelledby="lead-story">
    <ReadingCard>{lead.opening}</ReadingCard>
    <div id="lead-story" className="story-about">
      <strong lang="ja">{story.title}</strong>
      <span> {episodeNote(story)} </span>
      <b>Unread</b>
    </div>
  </Link>
);

const StoryList = ({ id, title, stories }: { id: string; title: string; stories: LevelledEpisode[] }) => {
  if (stories.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul className="story-list">
        {stories.map((story) => (
          <li key={story.id}>
            <Link to={textPath(story)}>
              <ReadingCard translation={episodeNote(story)}>{story.title}</ReadingCard>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

const NO_STORIES: Record<Stories, string> = { ...SHOWCASE_NO_STORIES, on: "Finish a few Learn batches and your first one arrives." };

const NoStories = ({ stories }: { stories: Stories }) => (
  <State mark="読" title="No stories yet" fact={NO_STORIES[stories]}>
    <Link className={buttonClass({ variant: "primary" })} to="/learn">
      Learn a batch
    </Link>
  </State>
);

const Listed = ({ lists: { lead, unread, levels } }: { lists: EpisodeLists }) => {
  const [first, ...rest] = unread;
  const read = levels.flatMap(({ level, episodes }) => episodes.map((episode) => ({ ...episode, level })));
  return (
    <>
      {first && lead && <LeadStory story={first} lead={lead} />}
      <StoryList id="unread-stories" title="Also unread" stories={rest} />
      <StoryList id="read-stories" title="Read them again" stories={read} />
    </>
  );
};

export const EpisodeList = ({ lists, counted }: { lists: EpisodeLists; counted: boolean }) => {
  const { waiting } = useHome();
  const { unread, levels } = lists;
  const empty = unread.length + levels.length === 0;
  useEffect(() => {
    if (counted) waiting({ "/reading": unread.length });
  }, [counted, unread, waiting]);
  return (
    <TableScreen>
      <section aria-labelledby="reading-title" className="reading">
        <header>
          <h1 id="reading-title">Stories written from your cards</h1>
          <Link className="reading-practice" to="/reading/practice">
            Practice Texts
          </Link>
        </header>
        {empty ? <NoStories stories={lists.stories} /> : <Listed lists={lists} />}
      </section>
    </TableScreen>
  );
};
