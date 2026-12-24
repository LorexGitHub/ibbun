import { useEffect } from "react";
import { Link } from "react-router";
import { buttonClass, GrabCard, ReadingCard, State, TableScreen, useHome } from "@ibbun/ui";
import type { Episode, EpisodeLists, Lead, TextLevel, UnreadEpisode } from "../contract.ts";
import "./reading.css";

const LEAD_CARDS = 4;

export const levelName = (level: TextLevel) => (level === "unlevelled" ? "Unlevelled" : level);

const textPath = (episode: Episode) => `/reading/texts/${episode.id}`;

const LeadStory = ({ story, lead }: { story: UnreadEpisode; lead: Lead }) => (
  <div className="story-lead">
    <ReadingCard>{lead.opening}</ReadingCard>
    <div className="story-about">
      <small>
        Episode {story.episode}, {levelName(story.level)}
      </small>
      <h3 lang="ja">{story.title}</h3>
      <ul aria-label="Cards in it" className="story-cards">
        {lead.cards.slice(0, LEAD_CARDS).map((card) => (
          <li key={card.id}>
            <GrabCard pattern={card.pattern} />
          </li>
        ))}
      </ul>
      <Link className={buttonClass({ variant: "primary" })} to={textPath(story)}>
        Read
      </Link>
    </div>
  </div>
);

const Stories = <S extends Episode>({ stories, noteOf }: { stories: readonly S[]; noteOf: (story: S) => string }) => (
  <ul className="story-list">
    {stories.map((story) => (
      <li key={story.id}>
        <Link to={textPath(story)}>
          <span lang="ja">{story.title}</span>
          <small>{noteOf(story)}</small>
        </Link>
      </li>
    ))}
  </ul>
);

const Unread = ({ unread, lead }: Pick<EpisodeLists, "unread" | "lead">) => {
  const [first, ...rest] = unread;
  if (!first || !lead) return null;
  return (
    <section aria-labelledby="unread-stories">
      <h2 id="unread-stories">Unread</h2>
      <LeadStory story={first} lead={lead} />
      {rest.length > 0 && <Stories stories={rest} noteOf={({ episode, level }) => `Episode ${episode}, ${levelName(level)}`} />}
    </section>
  );
};

const Earlier = ({ levels }: Pick<EpisodeLists, "levels">) => (
  <section aria-labelledby="earlier-episodes">
    <h2 id="earlier-episodes">Earlier episodes</h2>
    {levels.map(({ level, episodes }) => (
      <div key={level}>
        <h3>{levelName(level)}</h3>
        <Stories stories={episodes} noteOf={({ episode }) => `Episode ${episode}`} />
      </div>
    ))}
  </section>
);

const NoStories = () => (
  <State mark="読" title="No stories yet" fact="Finish a Learn batch and your first one arrives.">
    <Link className={buttonClass({ variant: "primary" })} to="/learn">
      Learn a batch
    </Link>
  </State>
);

export const EpisodeList = ({ lists: { lead, unread, levels }, counted }: { lists: EpisodeLists; counted: boolean }) => {
  const { waiting } = useHome();
  useEffect(() => {
    if (counted) waiting({ "/reading": unread.length });
  }, [counted, unread, waiting]);
  return (
    <TableScreen>
      <section aria-labelledby="reading-title" className="reading">
        <header>
          <h1 id="reading-title">Reading</h1>
          <Link className={buttonClass()} to="/reading/practice">
            Practice Texts
          </Link>
        </header>
        {unread.length === 0 && levels.length === 0 && <NoStories />}
        <Unread unread={unread} lead={lead} />
        {levels.length > 0 && <Earlier levels={levels} />}
      </section>
    </TableScreen>
  );
};
