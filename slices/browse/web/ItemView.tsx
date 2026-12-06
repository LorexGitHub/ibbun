import { Link } from "react-router";
import { Attribution, buttonClass, pillClass, Screen, STILL } from "@ibbun/ui";
import type { Detail, ItemPage } from "../contract.ts";
import { itemPath, levelLabel, masteryName } from "./BrowseView.tsx";

const DetailView = ({ d }: { d: Detail }) => (
  <>
    <p className="item-meaning">{d.meaning}</p>
    <dl className="item-facts">
      <dt>Forms</dt>
      <dd lang="ja">{d.forms.map((f) => `${f.text} (${f.register})`).join("、")}</dd>
      <dt>Formation</dt>
      <dd>{d.formation.join("; ")}</dd>
      <dt>Register</dt>
      <dd>{d.register}</dd>
    </dl>
    {d.japaneseExplanation && <p lang="ja">{d.japaneseExplanation}</p>}
    {d.notes && <p>{d.notes}</p>}
  </>
);

/** Where Learn runs a Grammar Point early (docs/learning-path.md#learn-now). */
export const learnNowHref = (id: string) => `/learn?now=${encodeURIComponent(id)}`;

/** Where Cram practises one Grammar Point, Locked or not. */
export const cramHref = (id: string) => `/cram?items=${encodeURIComponent(id)}`;

/** One Grammar Point on its own page, in the sky; its actions are the seabed's. Locked points can always be read here; Learn now starts them early. */
export const ItemView = ({ page }: { page: ItemPage }) => {
  const cram = (
    <a className={buttonClass({ variant: page.introduced ? "primary" : undefined })} href={cramHref(page.id)}>
      Cram this
    </a>
  );
  return (
    <Screen
      water={STILL}
      sky={
        <article aria-labelledby="item-title" className="item">
          <p>
            <Link to="/browse">Library</Link>
          </p>
          <h1 id="item-title" lang="ja">
            {page.detail.title}
          </h1>
          <p className="item-tags">
            <span className={pillClass(false)}>{levelLabel(page.level)}</span>
            <span className={pillClass(false)}>{masteryName(page.mastery)}</span>
            {page.locked && <span className={pillClass(true)}>Locked</span>}
          </p>
          <section className="item-part">
            <DetailView d={page.detail} />
          </section>
          {page.related.length > 0 && (
            <section className="item-part">
              <h2>Related grammar</h2>
              <ul className="item-links">
                {page.related.map(({ summary, note }) => (
                  <li key={summary.id}>
                    <Link to={itemPath(summary.id)}>
                      <span lang="ja">{summary.label}</span> {summary.meaning}
                    </Link>
                    {note && <small> {note}</small>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {page.examples.length > 0 && (
            <section className="item-part">
              <h2>Examples</h2>
              <ul className="item-examples">
                {page.examples.map((e) => (
                  <li key={e.id}>
                    <span lang="ja">{e.text}</span>
                    {e.translation && <small> {e.translation}</small>}
                    <Attribution credits={e.credits} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Attribution credits={page.credits} />
        </article>
      }
      seabed={
        page.introduced ? (
          cram
        ) : (
          <a className={buttonClass({ variant: "primary" })} href={learnNowHref(page.id)}>
            Learn now
          </a>
        )
      }
      secondary={page.introduced ? undefined : cram}
    />
  );
};
