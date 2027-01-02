import { useEffect, useState } from "react";
import { Link } from "react-router";
import { buttonClass, ReadingCard, State, TableScreen, useHome } from "@ibbun/ui";
import { JLPT_LEVELS, SHOWCASE_NO_STORIES, type JlptLevel, type Stories } from "@ibbun/shared";
import type { EpisodeLists, LevelledEpisode, SampleStory, Story, TextLevel } from "../contract.ts";
import "./reading.css";
import { message, t } from "./words.ts";

const levelName = (level: TextLevel) => (level === "unlevelled" ? t("Unlevelled") : level);

export const episodeNote = ({ episode, level }: Pick<LevelledEpisode, "episode" | "level">) => t("Episode {n}, {level}", { n: episode, level: levelName(level) });

export const textPath = ({ id }: Pick<LevelledEpisode, "id">) => `/reading/texts/${id}`;

const LEVELS: TextLevel[] = [...JLPT_LEVELS, "unlevelled"];

type Choice<T> = { value: T; label: string };

const Filter = <T extends string>({ label, choices, value, onPick }: { label: string; choices: Choice<T>[]; value: T; onPick: (value: T) => void }) => (
  <fieldset role="radiogroup" aria-label={label} className="story-filter">
    {choices.map((choice) => (
      <label key={choice.value}>
        <input type="radio" className="visually-hidden" name={`stories-${label}`} checked={choice.value === value} onChange={() => onPick(choice.value)} />
        {choice.label}
      </label>
    ))}
  </fieldset>
);

const Cards = ({ stories, chosen, onChoose }: { stories: Story[]; chosen: Story; onChoose: (id: string) => void }) => (
  <ul aria-label={t("Stories")} className="story-list">
    {stories.map((story) => (
      <li key={story.id}>
        <button type="button" aria-label={`${story.title} ${episodeNote(story)}`} aria-pressed={story.id === chosen.id} data-episode={story.episode} onClick={() => onChoose(story.id)}>
          <ReadingCard translation={episodeNote(story)}>{story.title}</ReadingCard>
        </button>
      </li>
    ))}
  </ul>
);

const Preview = ({ story }: { story: Story }) => (
  <section aria-label={t("Preview")} className="story-preview">
    <h2 lang="ja">{story.title}</h2>
    <p>{episodeNote(story)}</p>
    <p key={story.id} className="story-opening" lang="ja">
      {story.opening}
    </p>
    <Link className={buttonClass({ variant: "primary" })} to={textPath(story)}>
      {t("Read the story")}
    </Link>
  </section>
);

const NO_STORIES: Record<Stories, string> = { ...SHOWCASE_NO_STORIES, on: "Finish a few Learn batches and your first one arrives." };

const NoStories = ({ stories }: { stories: Stories }) => (
  <State mark="読" title={t("No stories yet")} fact={message(NO_STORIES[stories])}>
    <Link className={buttonClass({ variant: "primary" })} to="/learn">
      {t("Learn a batch")}
    </Link>
  </State>
);

const Samples = ({ samples, stories }: { samples: SampleStory[]; stories: Stories }) => (
  <>
    <section aria-labelledby="sample-stories">
      <h2 id="sample-stories">{t("Sample stories")}</h2>
      <ul className="story-list">
        {samples.map(({ id, title, level }) => (
          <li key={id}>
            <Link to={`/reading/passages/${id}`} aria-label={`${title} ${t("Sample story, {level}", { level })}`}>
              <ReadingCard translation={t("Sample story, {level}", { level })}>{title}</ReadingCard>
            </Link>
          </li>
        ))}
      </ul>
    </section>
    <p>{message(NO_STORIES[stories])}</p>
  </>
);

const Empty = ({ samples, stories }: { samples: SampleStory[]; stories: Stories }) =>
  samples.length > 0 ? <Samples samples={samples} stories={stories} /> : <NoStories stories={stories} />;

type Shelf = "unread" | "read";
type LevelChoice = TextLevel | "all";

const Listed = ({ texts, level = "all" }: { texts: Story[]; level?: LevelChoice }) => {
  const [atLevel, setAtLevel] = useState(level);
  const here = texts.filter((story) => atLevel === "all" || story.level === atLevel);
  const on: Record<Shelf, Story[]> = { unread: here.filter(({ read }) => !read), read: here.filter(({ read }) => read) };
  const [shelf, setShelf] = useState<Shelf>(on.unread.length > 0 ? "unread" : "read");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const stories = on[shelf];
  const [chosen = stories[0]] = stories.filter(({ id }) => id === chosenId);
  const levels = LEVELS.filter((value) => value === atLevel || texts.some((story) => story.level === value));
  return (
    <>
      <div className="story-filters">
        <Filter label={t("Show")} value={shelf} onPick={setShelf} choices={[{ value: "unread", label: t("Unread {n}", { n: on.unread.length }) }, { value: "read", label: t("Read {n}", { n: on.read.length }) }]} />
        <Filter<LevelChoice> label={t("Level")} value={atLevel} onPick={setAtLevel} choices={[{ value: "all", label: t("All") }, ...levels.map((value) => ({ value, label: levelName(value) }))]} />
      </div>
      {chosen ? (
        <div className="story-shelf">
          <Cards stories={stories} chosen={chosen} onChoose={setChosenId} />
          <Preview story={chosen} />
        </div>
      ) : (
        <p role="status">{shelf === "unread" ? t("No unread stories here.") : t("No read stories here.")}</p>
      )}
    </>
  );
};

export const EpisodeList = ({ lists: { texts, stories, samples: all }, level }: { lists: EpisodeLists; level?: JlptLevel }) => {
  const { waiting } = useHome();
  const samples = all.filter((sample) => level === undefined || sample.level === level);
  const unread = texts.filter(({ read }) => !read).length;
  useEffect(() => waiting({ "/reading": unread }), [unread, waiting]);
  return (
    <TableScreen>
      <section aria-labelledby="reading-title" className="reading">
        <header>
          <h1 id="reading-title">{samples.length > 0 ? t("Stories") : t("Stories written from your cards")}</h1>
          <Link className="reading-practice" to="/reading/practice">
            {t("Practice Texts")}
          </Link>
        </header>
        {texts.length === 0 ? <Empty samples={samples} stories={stories} /> : <Listed texts={texts} level={level} />}
      </section>
    </TableScreen>
  );
};
