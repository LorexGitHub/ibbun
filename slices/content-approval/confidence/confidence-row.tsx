import { useEffect, useState } from "react";
import { Loading } from "@ibbun/ui";
import { ConfidenceWire, RANGES, readWire, type ConfidenceReport, type Range } from "./wire.ts";
import { t } from "../words.ts";

export type Loaded = { report?: ConfidenceReport; error?: string };

const RANGE_LABEL = { "7d": "Last 7 days", "30d": "Last 30 days" } as const satisfies Record<(typeof RANGES)[number], string>;

const percent = (share: number) => `${Math.round(share * 100)}%`;
const usd = (value: number | null) => (value === null ? t("no cost yet") : `$${value.toFixed(4)}`);
const tokens = (value: number) => Math.round(value).toLocaleString("en-US");

const Role = ({ label, cost }: { label: string; cost: ConfidenceReport["cost"]["writer"] }) => {
  const used = cost.inputTokens !== null && cost.outputTokens !== null ? ` ${t("({input} in, {output} out)", { input: tokens(cost.inputTokens), output: tokens(cost.outputTokens) })}` : "";
  return <li>{t("{label}: mean {mean}, p90 {p90}", { label, mean: usd(cost.mean), p90: usd(cost.p90) }) + used}</li>;
};

const Shares = ({ report }: { report: ConfidenceReport }) => {
  const { shares } = report.confidence;
  if (shares === null) return <>{t("no Confidence yet")}</>;
  return (
    <>
      {t("High {high}, Medium {medium},", { high: percent(shares.high), medium: percent(shares.medium) })}{" "}
      <span style={report.lowOverThreshold ? { color: "var(--color-error)" } : undefined}>
        {t("Low {low}", { low: percent(shares.low) })}
        {report.lowOverThreshold && ` ${t("(above {threshold})", { threshold: percent(report.lowShareThreshold) })}`}
      </span>
    </>
  );
};

export const ConfidenceRow = ({ report, error, range, onRange }: { report?: ConfidenceReport; error?: string; range: Range; onRange: (next: Range) => void }) => (
  <section className="approval-paper" aria-label={t("Batch Text Confidence")}>
    <h2>{t("Batch Text Confidence")}</h2>
    <div className="approval-fields">
      <label>
        {t("Range")}
        <select value={range} onChange={(e) => RANGES.filter((r) => r === e.target.value).forEach(onRange)}>
          {RANGES.map((r) => (
            <option key={r} value={r}>
              {t(RANGE_LABEL[r])}
            </option>
          ))}
        </select>
      </label>
    </div>
    {error && <p role="alert">{error}</p>}
    {!error && !report && <Loading />}
    {report && (
      <>
        <p>
          {t("{n} Batch Texts:", { n: report.confidence.texts })}{" "}
          <Shares report={report} />
          {". "}
          {report.confidence.pending > 0 && `${t("{n} waiting for a Confidence.", { n: report.confidence.pending })} `}
          {t("{n} batches left without a text.", { n: report.withoutText })}
        </p>
        <p>{t("Token cost per text ({n} texts): mean {mean}, p90 {p90}", { n: report.cost.texts, mean: usd(report.cost.total.mean), p90: usd(report.cost.total.p90) })}</p>
        <ul>
          <Role label={t("Writer")} cost={report.cost.writer} />
          <Role label={t("Reviewer")} cost={report.cost.reviewer} />
        </ul>
        {report.cost.unsplitRuns > 0 && <p>{t("{n} runs from before input and output tokens were recorded are left out of the token counts.", { n: report.cost.unsplitRuns })}</p>}
      </>
    )}
  </section>
);

export const loadConfidence = async (range: Range, send: typeof fetch = fetch): Promise<Loaded> => {
  const response = await send(`/api/content-approval/confidence?range=${range}`, { credentials: "same-origin" });
  if (!response.ok) return { error: response.status === 403 ? t("Supervisors only.") : t("Could not load the Confidence figures.") };
  const report = await readWire(response, ConfidenceWire);
  return report ? { report } : { error: t("The Confidence figures came in a shape this page does not know.") };
};

export const ConfidenceRoute = () => {
  const [range, setRange] = useState<Range>("7d");
  const [loaded, setLoaded] = useState<Loaded>({});
  useEffect(() => {
    setLoaded({});
    void loadConfidence(range).then(setLoaded);
  }, [range]);
  return <ConfidenceRow {...loaded} range={range} onRange={setRange} />;
};
