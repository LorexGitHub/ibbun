import { useEffect, useState } from "react";
import { Loading, State, TableScreen } from "@ibbun/ui";
import { CreditsResponse, type CreditEntry } from "../contract.ts";
import { LEVEL_CREDITS, LEVEL_NOTE } from "./notices.ts";
import "./credits.css";

const live = ({ version, appliedAt }: CreditEntry) =>
  version === null && appliedAt === null ? "not imported yet" : [version, appliedAt?.slice(0, 10)].filter(Boolean).join(" · ");

const COLUMNS = ["Source", "Licence", "Live version"] as const;

const Source = ({ credit }: { credit: CreditEntry }) => (
  <tr>
    <th scope="row"><a href={credit.url}>{credit.name}</a></th>
    <td data-head={COLUMNS[1]}>{credit.licenceName}</td>
    <td data-head={COLUMNS[2]}>{live(credit)}</td>
  </tr>
);

export const CreditsView = ({ credits }: { credits: readonly CreditEntry[] }) => (
  <>
    <header>
      <h1>Credits</h1>
      <p>ibbun is built on open data. Each source keeps its own licence.</p>
    </header>
    <div className="credits-paper">
      <table>
        <thead>
          <tr>{COLUMNS.map((name) => <th key={name} scope="col">{name}</th>)}</tr>
        </thead>
        <tbody>{credits.map((credit) => <Source key={credit.name} credit={credit} />)}</tbody>
      </table>
    </div>
    <section className="credits-paper" aria-labelledby="levels-heading">
      <h2 id="levels-heading">JLPT levels are estimates</h2>
      <p>{LEVEL_NOTE}</p>
      <ul>
        {LEVEL_CREDITS.map((c) => (
          <li key={c.name}><a href={c.href}>{c.name}</a>, {c.role}</li>
        ))}
      </ul>
    </section>
  </>
);

export type Loaded = CreditEntry[] | "failed" | null;

const Shown = ({ credits, onRetry }: { credits: Loaded; onRetry: () => void }) => {
  if (credits === null) return <Loading>Loading credits…</Loading>;
  if (credits !== "failed") return <CreditsView credits={credits} />;
  return (
    <div className="credits-paper">
      <State heading={1} title="The credits did not load" onRetry={onRetry} />
    </div>
  );
};

export const CreditsState = (props: { credits: Loaded; onRetry: () => void }) => (
  <TableScreen>
    <article className="credits"><Shown {...props} /></article>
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
