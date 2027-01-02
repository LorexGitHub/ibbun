import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { Button, language, State, TableScreen } from "@ibbun/ui";
import { useLeaving } from "../leaving.ts";
import { QueuedWire, readWire, SpotChecksWire, type KindReport, type SampleItem } from "../src/wire.ts";
import "../approval.css";
import { message, t } from "../words.ts";

export type { KindReport, SampleItem };
export type ReReviewFilter = { generationRunId?: string; rubricVersion?: string; model?: string };

const REASON_NOTE = {
  calibration: "Calibration: every approval after a version change.",
  random: "Random sample of the reviewer's approvals.",
  held: "Held: this kind is paused, so the draft is not live until you approve it.",
  "re-review": "Queued by you for re-review.",
} as const satisfies Record<SampleItem["reason"], string>;

const KIND_LABEL = { example: "Examples", "japanese-explanation": "Japanese Explanations", "grammar-fields": "Grammar Point fields", "practice-text": "Practice Texts" } as const satisfies Record<KindReport["kind"], string>;

const kindLabel = (kind: KindReport["kind"]) => t(KIND_LABEL[kind]);

const percent = (rate: number) => `${Math.round(rate * 100)}%`;

const KindRow = ({ report, window, onResume }: { report: KindReport; window: number; onResume: (kind: KindReport["kind"]) => void }) => (
  <li>
    <div>
      <p>
        <strong>{kindLabel(report.kind)}</strong>
      </p>
      <p data-paused={report.paused || undefined}>{report.paused ? t("Auto-approval paused") : t("Auto-approving")}</p>
      <p>
        {t("Error rate {rate} of the last {n} sampled (up to {window}).", { rate: percent(report.errorRate), n: report.sampled, window })}
        {report.calibrationLeft > 0 && ` ${t("Calibrating: the next {n} approvals are all sampled.", { n: report.calibrationLeft })}`}
      </p>
    </div>
    {report.paused && <Button onClick={() => onResume(report.kind)}>{t("Resume {kind}", { kind: kindLabel(report.kind) })}</Button>}
  </li>
);

const reviewerNote = (sample: SampleItem) => (sample.model ? `${t("{model}, rubric {version}.", { model: sample.model, version: String(sample.rubricVersion) })} ` : "");

const SampleBody = ({ sample }: { sample: SampleItem }) => (
  <>
    <p lang="ja">{sample.text}</p>
    {sample.translation && <p>{sample.translation}</p>}
    <p>
      <strong>{kindLabel(sample.kind)}</strong>
    </p>
    <p>{t(REASON_NOTE[sample.reason])}</p>
    <p>
      {reviewerNote(sample)}{t("Record {id}.", { id: sample.record.id })} {new Date(sample.at).toLocaleString(language() === "ja" ? "ja" : undefined)}
    </p>
  </>
);

type OnVerdict = (sample: SampleItem, verdict: "confirm" | "reject", note: string) => void;

const SampleRow = ({ sample, leaving, onVerdict }: { sample: SampleItem; leaving: boolean; onVerdict: OnVerdict }) => {
  const [note, setNote] = useState("");
  return (
    <li data-leaving={leaving || undefined}>
      <div>
        <SampleBody sample={sample} />
        <label>
          {t("Note")}
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <div className="approval-verdict">
        <Button disabled={leaving} onClick={() => onVerdict(sample, "reject", note)}>{t("Reject")}</Button>
        <Button variant="primary" disabled={leaving} onClick={() => onVerdict(sample, "confirm", note)}>{sample.reason === "held" ? t("Approve") : t("Looks right")}</Button>
      </div>
    </li>
  );
};

const FILTERS = { generationRunId: "Generation Run", rubricVersion: "Rubric version", model: "Model" } as const;

const isFilterKey = (value: string): value is keyof typeof FILTERS => value in FILTERS;

const ReReviewForm = ({ onQueue, queued }: { onQueue: (filter: ReReviewFilter) => void; queued: number | null }) => {
  const [by, setBy] = useState<keyof typeof FILTERS>("generationRunId");
  const [value, setValue] = useState("");
  return (
    <section className="approval-paper" aria-label={t("Re-review")}>
      <h2>{t("Re-review")}</h2>
      <p>{t("Put the live approvals matching a filter in front of you again. A rubric or model change never does this on its own.")}</p>
      <div className="approval-fields">
        <label>
          {t("By")}
          <select value={by} onChange={(e) => isFilterKey(e.target.value) && setBy(e.target.value)}>
            {Object.entries(FILTERS).map(([key, label]) => (
              <option key={key} value={key}>
                {message(label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Value")}
          <input value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
      </div>
      <Button onClick={() => value.trim() !== "" && onQueue({ [by]: value.trim() })}>{t("Queue re-review")}</Button>
      {queued !== null && <p role="status">{t("{n} queued.", { n: queued })}</p>}
    </section>
  );
};

export const SpotChecksScreen = ({
  kinds,
  samples,
  window = 50,
  queued = null,
  error,
  leaving = [],
  onVerdict,
  onResume,
  onReReview,
}: {
  kinds: KindReport[];
  samples: SampleItem[];
  window?: number;
  queued?: number | null;
  error?: string;
  leaving?: readonly string[];
  onVerdict: OnVerdict;
  onResume: (kind: KindReport["kind"]) => void;
  onReReview: (filter: ReReviewFilter) => void;
}) => (
  <TableScreen>
    <div className="approval">
      <header>
        <h1>{t("Spot-checks")}</h1>
        <a href="/admin/content-approval">{t("Content Approval")}</a>
        <p>{t("A sample of what the reviewer approved, for you to judge.")}</p>
      </header>
      <section className="approval-paper" aria-labelledby="samples-title">
        <h2 id="samples-title">{t("Waiting for you")}</h2>
        {error && <p role="alert">{error}</p>}
        {!error && samples.length === 0 && <State inline heading={3} title={t("No samples are waiting.")} note={t("Reviewer approvals drawn for a spot-check land here.")} />}
        <ul>
          {samples.map((sample) => (
            <SampleRow key={sample.id} sample={sample} leaving={leaving.includes(sample.id)} onVerdict={onVerdict} />
          ))}
        </ul>
      </section>
      {kinds.length > 0 && (
        <section className="approval-paper" aria-labelledby="kinds-title">
          <h2 id="kinds-title">{t("Auto-approval")}</h2>
          <ul>
            {kinds.map((report) => (
              <KindRow key={report.kind} report={report} window={window} onResume={onResume} />
            ))}
          </ul>
        </section>
      )}
      <ReReviewForm onQueue={onReReview} queued={queued} />
    </div>
  </TableScreen>
);

type Loaded = { kinds: KindReport[]; samples: SampleItem[]; error?: string };

const BASE = "/api/content-approval/sampling";

export const loadSpotChecks = async (send: typeof fetch = fetch): Promise<Loaded> => {
  const response = await send(`${BASE}/spot-checks`, { credentials: "same-origin" });
  if (!response.ok) return { kinds: [], samples: [], error: response.status === 403 ? t("Supervisors only.") : t("Could not load the spot-checks.") };
  const body = await readWire(response, SpotChecksWire);
  return body ? { kinds: body.kinds, samples: body.samples } : { kinds: [], samples: [], error: t("The spot-checks answered in a shape this page does not know.") };
};

const post = (path: string, body: unknown, send: typeof fetch) =>
  send(`${BASE}${path}`, {
    method: "POST",
    credentials: "same-origin",
    ...(body !== undefined && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });

export const sendVerdict = (
  id: string,
  verdict: "confirm" | "reject",
  note: string,
  expectedVersions: SampleItem["versions"],
  send: typeof fetch = fetch,
) =>
  post(`/spot-checks/${id}/verdict`, { verdict, ...(note.trim() !== "" && { note: note.trim() }), expectedVersions }, send);

export const resumeKind = (kind: string, send: typeof fetch = fetch) => post(`/kinds/${kind}/resume`, undefined, send);

export const queueReReview = async (filter: ReReviewFilter, send: typeof fetch = fetch): Promise<number | null> => {
  const response = await post("/re-reviews", filter, send);
  const body = response.ok ? await readWire(response, QueuedWire) : undefined;
  return body ? body.queued : null;
};

const Refusal = z.strictObject({ message: z.string().min(1).max(2000) });

export const submitVerdict = async (sample: SampleItem, verdict: "confirm" | "reject", note: string, send: typeof fetch = fetch): Promise<Loaded> => {
  const response = await sendVerdict(sample.id, verdict, note, sample.versions, send);
  const refusal = response.ok ? undefined : await readWire(response, Refusal);
  const next = await loadSpotChecks(send);
  return response.ok ? next : { ...next, error: refusal ? refusal.message : t("Could not save the verdict.") };
};

export const SpotChecksRoute = () => {
  const [loaded, setLoaded] = useState<Loaded>({ kinds: [], samples: [] });
  const [queued, setQueued] = useState<number | null>(null);
  const refresh = useCallback(() => loadSpotChecks().then(setLoaded), []);
  useEffect(() => void refresh(), [refresh]);
  const { leaving, leave } = useLeaving(setLoaded);
  return (
    <SpotChecksScreen
      {...loaded}
      leaving={leaving}
      queued={queued}
      onVerdict={(sample, verdict, note) => leave(sample.id, () => submitVerdict(sample, verdict, note))}
      onResume={async (kind) => {
        await resumeKind(kind);
        await refresh();
      }}
      onReReview={async (filter) => {
        setQueued(await queueReReview(filter));
        await refresh();
      }}
    />
  );
};
