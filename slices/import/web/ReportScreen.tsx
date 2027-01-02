import { useEffect, useState } from "react";
import { language, Loading, TableScreen } from "@ibbun/ui";
import { RunsResponse, type RunReport } from "../contract.ts";
import "./imports.css";
import { message, t } from "./words.ts";

const COUNT_LABELS: [string, string][] = [
  ["added", "added"],
  ["changed", "changed"],
  ["retired", "retired"],
  ["superseded", "superseded"],
  ["staleOverrides", "overrides stale"],
  ["orphanedOverrides", "overrides orphaned"],
  ["examplesRedrafted", "Examples back to Draft"],
  ["suspended", "Study Items suspended"],
];

const DATASETS = new Map([
  ["jmdict", "JMdict"],
  ["kanjidic", "KANJIDIC2"],
  ["tatoeba", "Tatoeba"],
  ["tanos", "Tanos"],
  ["tanos-grammar", "Tanos grammar"],
  ["yomitan", "yomitan-jlpt-vocab"],
]);

const RESULTS = new Map([
  ["applied", "Done"],
  ["applying", "Not finished"],
  ["breaker tripped", "Held by the circuit breaker"],
]);

const nameIn = (names: Map<string, string>, key: string) => message(names.get(key) || key);

const midnight = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();

const daysBetween = (from: Date, to: Date) => Math.round((midnight(to) - midnight(from)) / 86_400_000);

const RECENT = ["Today", "Yesterday"] as const;

const wentLive = (appliedAt: string | null, now: Date) => {
  if (!appliedAt) return t("Not applied");
  const at = new Date(appliedAt);
  const day = RECENT[daysBetween(at, now)];
  const place = language() === "ja" ? "ja" : "en-GB";
  return day ? `${t(day)}, ${at.toLocaleTimeString(place, { hour: "2-digit", minute: "2-digit" })}` : at.toLocaleDateString(place, { day: "numeric", month: "long", year: "numeric" });
};

const changesOf = ({ counts, status }: RunReport) => {
  const said = COUNT_LABELS.filter(([key]) => counts[key]).map(([key, label]) => `${message(label)} ${counts[key]}`).join(", ");
  if (said) return said.charAt(0).toUpperCase() + said.slice(1);
  return status === "applying" ? t("Not known until it finishes") : t("Nothing changed");
};

const COLUMNS = ["Dataset", "Result", "When", "What changed"] as const;

const RunRow = ({ run, now }: { run: RunReport; now: Date }) => (
  <tr data-held={run.status === "breaker tripped" || undefined}>
    <th scope="row">
      {nameIn(DATASETS, run.dataset)}
      <small>{run.upstreamVersion}</small>
    </th>
    <td>{nameIn(RESULTS, run.status)}</td>
    <td>{wentLive(run.appliedAt, now)}</td>
    <td>
      <p>{changesOf(run)}</p>
      {run.diff && <p>{t("Against the previous snapshot: {added} keys added, {changed} changed, {gone} gone.", { added: run.diff.added, changed: run.diff.changed, gone: run.diff.gone })}</p>}
      <a href={run.queuePath}>{t("Open in the Content Approval queue")}</a>
    </td>
  </tr>
);

export const RunList = ({ runs, now = new Date() }: { runs: RunReport[]; now?: Date }) =>
  runs.length ? (
    <table>
      <thead>
        <tr>{COLUMNS.map((name) => <th key={name} scope="col">{t(name)}</th>)}</tr>
      </thead>
      <tbody>{runs.map((run) => <RunRow key={run.id} run={run} now={now} />)}</tbody>
    </table>
  ) : (
    <p>{t("No Import Run yet. The first one starts on its schedule.")}</p>
  );

type State = { kind: "loading" } | { kind: "failed"; message: string } | { kind: "ready"; runs: RunReport[] };

export const ReportScreen = () => {
  const [state, setState] = useState<State>({ kind: "loading" });
  useEffect(() => {
    fetch("/api/import/runs")
      .then(async (response) => {
        if (!response.ok) throw new Error(response.status === 401 ? "Log in as the supervisor to see Import Runs." : "Import Runs are for the supervisor.");
        const body = RunsResponse.safeParse(await response.json());
        if (!body.success) throw new Error("The Import Runs response is not in the expected shape.");
        setState({ kind: "ready", runs: body.data.runs });
      })
      .catch((error: Error) => setState({ kind: "failed", message: error.message }));
  }, []);
  return (
    <TableScreen>
      <section className="imports" aria-labelledby="imports-title">
        <header>
          <h1 id="imports-title">{t("Import Runs")}</h1>
          <p>{t("Dictionary imports and their reports.")}</p>
        </header>
        <div className="imports-paper">
          {state.kind === "loading" && <Loading />}
          {state.kind === "failed" && <p role="alert">{message(state.message)}</p>}
          {state.kind === "ready" && <RunList runs={state.runs} />}
        </div>
      </section>
    </TableScreen>
  );
};
