import { Link } from "react-router";
import { buttonClass, Card, State, STILL, useWater } from "@ibbun/ui";
import type { Episode, EpisodeLists, TextLevel } from "../contract.ts";
import "./reading.css";

export const levelName = (level: TextLevel) => (level === "unlevelled" ? "Unlevelled" : level);

const textPath = (episode: Episode) => `/reading/texts/${episode.id}`;

/** The Unread texts: the oldest leads with a Read button, the rest wait in a plain list. */
const Unread = ({ unread }: { unread: EpisodeLists["unread"] }) => {
  const [first, ...rest] = unread;
  if (!first) return null;
  return (
    <section aria-labelledby="unread-stories">
      <h2 id="unread-stories">Unread</h2>
      <Card>
        <div className="story-newest">
          <h3 lang="ja">{first.title}</h3>
          <span className="story-where">
            Episode {first.episode} · {levelName(first.level)}
          </span>
          <Link className={buttonClass({ variant: "primary", big: true })} to={textPath(first)}>
            Read
          </Link>
        </div>
      </Card>
      {rest.length > 0 && (
        <ul className="story-list">
          {rest.map((story) => (
            <li key={story.id}>
              <Link to={textPath(story)} lang="ja">
                {story.title}
              </Link>
              <span className="story-where">
                Episode {story.episode} · {levelName(story.level)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

const Earlier = ({ levels }: { levels: EpisodeLists["levels"] }) => (
  <section aria-labelledby="earlier-episodes">
    <h2 id="earlier-episodes">Earlier episodes</h2>
    {levels.map(({ level, episodes }) => (
      <div key={level}>
        <h3>{levelName(level)}</h3>
        <ul className="story-list">
          {episodes.map((episode) => (
            <li key={episode.id}>
              <Link to={textPath(episode)} lang="ja">
                {episode.title}
              </Link>
              <span className="story-where">Episode {episode.episode}</span>
            </li>
          ))}
        </ul>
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

/** The Learner's Batch Texts: Unread ones first, then the earlier episodes of each level. */
export const EpisodeList = ({ lists }: { lists: EpisodeLists }) => {
  useWater(STILL);
  return (
  <section aria-labelledby="reading-title" className="reading">
    <h1 id="reading-title">Reading</h1>
    {lists.unread.length === 0 && lists.levels.length === 0 && <NoStories />}
    <Unread unread={lists.unread} />
    {lists.levels.length > 0 && <Earlier levels={lists.levels} />}
    <p>
      <Link to="/reading/practice">Practice Texts</Link>
    </p>
  </section>
  );
};
