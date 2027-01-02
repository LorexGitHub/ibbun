import { Link, useParams } from "react-router";
import type { LevelledEpisode } from "../contract.ts";
import { loadMetIn } from "./api.ts";
import { episodeNote, textPath } from "./EpisodeList.tsx";
import { Shown, useLoaded } from "./screens.tsx";
import "./reading.css";
import { t } from "./words.ts";

const Slips = ({ texts }: { texts: LevelledEpisode[] }) => (
  <>
    <h2>{t("Met in your stories")}</h2>
    <ul className="met-texts">
      {texts.map((text) => (
        <li key={text.id}>
          <Link to={textPath(text)}>
            <strong lang="ja">{text.title}</strong>
            <span>{episodeNote(text)}</span>
          </Link>
        </li>
      ))}
    </ul>
  </>
);

export const MetInStories = () => {
  const { id = "" } = useParams();
  const loaded = useLoaded(() => loadMetIn(id), `met:${id}`);
  if (loaded.state === "loading") return null;
  return (
    <Shown loaded={loaded} inline>
      {({ texts }) => texts.length > 0 && <Slips texts={texts} />}
    </Shown>
  );
};
