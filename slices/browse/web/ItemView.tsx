import { Link } from "react-router";
import type { ReactNode } from "react";
import { Attribution, buttonClass, Loading, pillClass, ReadingCard, TableScreen, WidgetSlot } from "@ibbun/ui";
import type { Detail, ItemPage } from "../contract.ts";
import { itemPath, levelLabel, masteryName } from "./BrowseView.tsx";
import { leave, type Flying } from "./flight.ts";
import { PatternCard } from "./PatternCard.tsx";
import { t } from "./words.ts";

const DetailView = ({ d }: { d: Detail }) => (
  <>
    <p className="item-meaning">{d.meaning}</p>
    <dl className="item-facts">
      <dt>{t("Forms")}</dt>
      <dd lang="ja">{d.forms.map((f) => `${f.text} (${t(f.register)})`).join("、")}</dd>
      <dt>{t("Formation")}</dt>
      <dd>{d.formation.join("; ")}</dd>
      <dt>{t("Register")}</dt>
      <dd>{t(d.register)}</dd>
    </dl>
    {d.japaneseExplanation && <p lang="ja">{d.japaneseExplanation}</p>}
    {d.notes && <p>{d.notes}</p>}
  </>
);

export const learnNowHref = (id: string) => `/learn?now=${encodeURIComponent(id)}`;

export const cramHref = (id: string) => `/cram?items=${encodeURIComponent(id)}`;

const heroIn = (link: HTMLElement) => link.closest(".item")!.querySelector(".pattern-card")!;

const Frame = ({ card, panel, children }: { card: Omit<Flying, "down">; panel?: ReactNode; children: ReactNode }) => (
  <TableScreen panel={panel}>
    <article aria-labelledby="item-title" className="item">
      <Link className="item-back" to="/browse" onClick={(e) => leave({ ...card, down: false }, heroIn(e.currentTarget))}>
        {t("Back to your cards")}
      </Link>
      <PatternCard id={card.id} pattern={card.pattern} />
      {children}
    </article>
  </TableScreen>
);

export const ItemOpening = ({ card }: { card: Flying }) => (
  <Frame card={card}>
    <Loading />
  </Frame>
);

const Actions = ({ page }: { page: ItemPage }) => (
  <div className="item-actions">
    {!page.introduced && (
      <a className={buttonClass({ variant: "primary" })} href={learnNowHref(page.id)}>
        {t("Learn now")}
      </a>
    )}
    <a className={buttonClass({ variant: page.introduced ? "primary" : undefined })} href={cramHref(page.id)}>
      {t("Cram this")}
    </a>
  </div>
);

const Sentences = ({ examples }: { examples: ItemPage["examples"] }) => (
  <section className="item-part">
    <h2>{t("Sentences with this card")}</h2>
    <ul className="item-sentences">
      {examples.map((e) => (
        <li key={e.id}>
          <ReadingCard translation={e.translation}>{e.text}</ReadingCard>
          <Attribution credits={e.credits} />
        </li>
      ))}
    </ul>
  </section>
);

const RelatedCards = ({ related }: { related: ItemPage["related"] }) => (
  <section className="item-part">
    <h2>{t("Related grammar")}</h2>
    <ul className="item-links">
      {related.map(({ summary, note }) => (
        <li key={summary.id}>
          <Link to={itemPath(summary.id)}>
            <strong lang="ja">{summary.label}</strong> {summary.meaning}
            {note && <small> {note}</small>}
          </Link>
        </li>
      ))}
    </ul>
  </section>
);

export const ItemView = ({ page }: { page: ItemPage }) => (
  <Frame card={{ id: page.id, pattern: page.detail.pattern }} panel={<Actions page={page} />}>
    <div className="item-about">
      <h1 id="item-title" lang="ja">
        {page.detail.title}
      </h1>
      <p className="item-tags">
        <span className={pillClass(false)}>{levelLabel(page.level)}</span>
        <span className={pillClass(false)}>{masteryName(page.mastery)}</span>
        {page.locked && <span className={pillClass(true)}>{t("Locked")}</span>}
      </p>
      <DetailView d={page.detail} />
      <Attribution credits={page.credits} />
    </div>
    {page.examples.length > 0 && <Sentences examples={page.examples} />}
    <div className="item-part">
      <WidgetSlot name="item-texts" />
    </div>
    {page.related.length > 0 && <RelatedCards related={page.related} />}
  </Frame>
);
