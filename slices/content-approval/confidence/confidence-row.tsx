import { useEffect, useState } from "react";
import { Loading } from "@ibbun/ui";
import { ConfidenceWire, RANGES, readWire, type ConfidenceReport, type Range } from "./wire.ts";

export type Loaded = { report?: ConfidenceReport; error?: string };

const RANGE_LABEL: Record<(typeof RANGES)[number], string> = { "7d": "Last 7 days", "30d": "Last 30 days" };

const percent = (share: number) => `${Math.round(share * 100)}%`;
const usd = (value: number | null) => (value === null ? "no cost yet" : `$${value.toFixed(4)}`);
const tokens = (value: number) => Math.round(value).toLocaleString("en-US");

const Role = ({ label, cost }: { label: string; cost: ConfidenceReport["cost"]["writer"] }) => {
  const used = cost.inputTokens !== null && cost.outputTokens !== null ? ` (${tokens(cost.inputTokens)} in, ${tokens(cost.outputTokens)} out)` : "";
  return <li>{`${label}: mean ${usd(cost.mean)}, p90 ${usd(cost.p90)}${used}`}</li>;
};

const Shares = ({ report }: { report: ConfidenceReport }) => {
  const { shares } = report.confidence;
  if (shares === null) return <>no Confidence yet</>;
  return (
    <>
      {`High ${percent(shares.high)}, Medium ${percent(shares.medium)}, `}
      <span style={report.lowOverThreshold ? { color: "var(--color-error)" } : undefined}>
        {`Low ${percent(shares.low)}${report.lowOverThreshold ? ` (above ${percent(report.lowShareThreshold)})` : ""}`}
      </span>
    </>
  );
};

export const ConfidenceRow = ({ report, error, range, onRange }: { report?: ConfidenceReport; error?: string; range: Range; onRange: (next: Range) => void }) => (
  <section className="approval-paper" aria-label="Batch Text Confidence">
    <h2>Batch Text Confidence</h2>
    <div className="approval-fields">
      <label>
        Range
        <select value={range} onChange={(e) => RANGES.filter((r) => r === e.target.value).forEach(onRange)}>
          {RANGES.map((r) => (
            <option key={r} value={r}>
              {RANGE_LABEL[r]}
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
          {`${report.confidence.texts} Batch Texts: `}
          <Shares report={report} />
          {`. ${report.confidence.pending > 0 ? `${report.confidence.pending} waiting for a Confidence. ` : ""}${report.withoutText} batches left without a text.`}
        </p>
        <p>{`Token cost per text (${report.cost.texts} texts): mean ${usd(report.cost.total.mean)}, p90 ${usd(report.cost.total.p90)}`}</p>
        <ul>
          <Role label="Writer" cost={report.cost.writer} />
          <Role label="Reviewer" cost={report.cost.reviewer} />
        </ul>
        {report.cost.unsplitRuns > 0 && <p>{`${report.cost.unsplitRuns} runs from before input and output tokens were recorded are left out of the token counts.`}</p>}
      </>
    )}
  </section>
);

export const loadConfidence = async (range: Range, send: typeof fetch = fetch): Promise<Loaded> => {
  const response = await send(`/api/content-approval/confidence?range=${range}`, { credentials: "same-origin" });
  if (!response.ok) return { error: response.status === 403 ? "Supervisors only." : "Could not load the Confidence figures." };
  const report = await readWire(response, ConfidenceWire);
  return report ? { report } : { error: "The Confidence figures came in a shape this page does not know." };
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
