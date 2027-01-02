import type { StoryRun } from "./pieces.ts";
import { t } from "./words.ts";

export const StoryWords = ({ words }: { words: StoryRun[] }) => (
  <section className="reader-story-words" aria-labelledby="reader-story-words">
    <h2 id="reader-story-words">{t("Words in this story")}</h2>
    <ul>
      {words.map(({ text, story }) => (
        <li key={text}>
          <strong lang="ja">{text}</strong>
          <span lang="ja">{story.reading}</span>
          <span>{story.meaning}</span>
        </li>
      ))}
    </ul>
  </section>
);
