import { useEffect, useState } from "react";
import { Loading, State, TableScreen } from "@ibbun/ui";
import { CreditsResponse, type CreditEntry } from "../contract.ts";
import { LEVEL_CREDITS, LEVEL_NOTE } from "./notices.ts";
import "./credits.css";
import { rich, t } from "./words.ts";

const live = ({ version, appliedAt }: CreditEntry) =>
  version === null && appliedAt === null ? t("not imported yet") : [version, appliedAt?.slice(0, 10)].filter(Boolean).join(" · ");

const LIVE = "Live version";
const COLUMNS = ["Source", "Licence", LIVE] as const;

const Source = ({ credit }: { credit: CreditEntry }) => (
  <tr>
    <th scope="row"><a href={credit.url}>{credit.name}</a></th>
    <td>{credit.licenceName}</td>
    <td data-head={t(LIVE)}>{live(credit)}</td>
  </tr>
);

export const CreditsView = ({ credits }: { credits: readonly CreditEntry[] }) => (
  <>
    <header>
      <h1>{t("Credits")}</h1>
      <p>{t("ibbun is built on open data. Each source keeps its own licence.")}</p>
    </header>
    <div className="credits-paper">
      <table>
        <thead>
          <tr>{COLUMNS.map((name) => <th key={name} scope="col">{t(name)}</th>)}</tr>
        </thead>
        <tbody>{credits.map((credit) => <Source key={credit.name} credit={credit} />)}</tbody>
      </table>
    </div>
    <section className="credits-paper" aria-labelledby="levels-heading">
      <h2 id="levels-heading">{t("JLPT levels are estimates")}</h2>
      <p>{t(LEVEL_NOTE)}</p>
      <ul>
        {LEVEL_CREDITS.map((c) => (
          <li key={c.name}>{rich(c.credit, { name: <a href={c.href}>{c.name}</a> })}</li>
        ))}
      </ul>
    </section>
  </>
);

export type Loaded = CreditEntry[] | "failed" | null;

const Shown = ({ credits, onRetry }: { credits: Loaded; onRetry: () => void }) => {
  if (credits === null) return <Loading>{t("Loading credits…")}</Loading>;
  if (credits !== "failed") return <CreditsView credits={credits} />;
  return (
    <div className="credits-paper">
      <State heading={1} title={t("The credits did not load")} onRetry={onRetry} />
    </div>
  );
};

export const CreditsState = (props: { credits: Loaded; onRetry: () => void }) => (
  <TableScreen>
    <article className="credits">
      <Shown {...props} />
      <section className="credits-paper" aria-labelledby="software-heading">
        <h2 id="software-heading">{t("Software")}</h2>
        <p>{t("ibbun's web app contains open source packages. Their copyright lines and licences are in one text file.")}</p>
        <p><a href="/licences.txt" target="_blank" rel="noreferrer">{t("Open source licences")}</a></p>
      </section>
    </article>
  </TableScreen>
);

export const loadCredits = async (get: typeof fetch = fetch): Promise<CreditEntry[] | "failed"> => {
  try {
    const res = await get("/api/credits");
    if (!res.ok) return "failed";
    const body = CreditsResponse.safeParse(await res.json());
    return body.success ? body.data.credits : "failed";
  } catch {
    return "failed";
  }
};

export const CreditsPage = () => {
  const [credits, setCredits] = useState<Loaded>(null);
  const load = () => {
    setCredits(null);
    void loadCredits().then(setCredits);
  };
  useEffect(load, []);
  return <CreditsState credits={credits} onRetry={load} />;
};
