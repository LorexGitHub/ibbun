import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { WebPart } from "@ibbun/slice";
import { Button, language, State, TableScreen } from "@ibbun/ui";
import { ConfidenceRoute } from "./confidence/confidence-row.tsx";
import { useLeaving } from "./leaving.ts";
import { SpotChecksRoute } from "./sampling/spot-checks.tsx";
import { QueueWire, readWire, type QueueItem } from "./src/wire.ts";
import "./approval.css";
import { message, t } from "./words.ts";

export type { QueueItem };
export type Lane = QueueItem["lane"];
export type Filter = { reason: string; lane: string };

const LANE_NOTE = {
  supervisor: "Operational: goes straight to the supervisor.",
  reviewer: "Content: the reviewer agent decides, the supervisor samples.",
} as const satisfies Record<Lane, string>;

const REASON_IN_WORDS = new Map([
  ["escalated", "Escalated by the reviewer"],
  ["answer flag", "Answer flagged by a Learner"],
]);

const reasonName = (reason: string) => message(REASON_IN_WORDS.get(reason) ?? reason.charAt(0).toUpperCase() + reason.slice(1));

const Entry = ({ item, leaving, onResolve }: { item: QueueItem; leaving: boolean; onResolve: (id: string) => void }) => (
  <li data-leaving={leaving || undefined}>
    <div>
      <p>
        <strong>{reasonName(item.reason)}</strong>
      </p>
      <p>{t(LANE_NOTE[item.lane])}</p>
      <p>
        {item.recordId && `${t("Record {id}.", { id: item.recordId })} `}
        {item.generationRequestId && `${t("Generation Request {id}.", { id: item.generationRequestId })} `}
        {new Date(item.at).toLocaleString(language() === "ja" ? "ja" : undefined)}
      </p>
      {item.detail != null && <pre>{JSON.stringify(item.detail, null, 2)}</pre>}
    </div>
    <Button variant="primary" disabled={leaving} onClick={() => onResolve(item.id)}>
      {t("Resolve")}
    </Button>
  </li>
);

const Filters = ({ reasons, filter, onFilter }: { reasons: string[]; filter: Filter; onFilter: (next: Filter) => void }) => (
  <div className="approval-fields">
    <label>
      {t("Reason")}
      <select value={filter.reason} onChange={(e) => onFilter({ ...filter, reason: e.target.value })}>
        <option value="">{t("All")}</option>
        {reasons.map((r) => (
          <option key={r} value={r}>
            {reasonName(r)}
          </option>
        ))}
      </select>
    </label>
    <label>
      {t("Lane")}
      <select value={filter.lane} onChange={(e) => onFilter({ ...filter, lane: e.target.value })}>
        <option value="">{t("All")}</option>
        <option value="supervisor">{t("Supervisor")}</option>
        <option value="reviewer">{t("Reviewer")}</option>
      </select>
    </label>
  </div>
);

export const QueueScreen = ({
  items,
  reasons,
  filter,
  onFilter,
  onResolve,
  leaving = [],
  error,
  children,
}: {
  items: QueueItem[];
  reasons: string[];
  filter: Filter;
  onFilter: (next: Filter) => void;
  onResolve: (id: string) => void;
  leaving?: readonly string[];
  error?: string;
  children?: ReactNode;
}) => (
  <TableScreen>
    <div className="approval">
      <header>
        <h1>{t("Content Approval")}</h1>
        <a href="/admin/content-approval/spot-checks">{t("Spot-checks")}</a>
        <p>{t("Drafts wait here before a Learner sees them.")}</p>
      </header>
      <section className="approval-paper" aria-label={t("Content Approval queue")}>
        <h2>{t("Waiting for you")}</h2>
        <Filters reasons={reasons} filter={filter} onFilter={onFilter} />
        {error && <p role="alert">{error}</p>}
        {!error && items.length === 0 && <State inline heading={3} title={t("Nothing is waiting.")} note={t("Escalated reviews and failed generation land here.")} />}
        <ul>
          {items.map((item) => (
            <Entry key={item.id} item={item} leaving={leaving.includes(item.id)} onResolve={onResolve} />
          ))}
        </ul>
      </section>
      {children}
    </div>
  </TableScreen>
);

type Loaded = { items: QueueItem[]; reasons: string[]; error?: string };

export const loadQueue = async (filter: Filter, send: typeof fetch = fetch): Promise<Loaded> => {
  const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
  const response = await send(`/api/content-approval/queue?${query}`, { credentials: "same-origin" });
  if (!response.ok) return { items: [], reasons: [], error: response.status === 403 ? t("Supervisors only.") : t("Could not load the queue.") };
  const body = await readWire(response, QueueWire);
  return body ? { items: body.entries, reasons: [...body.reasons] } : { items: [], reasons: [], error: t("The queue answered in a shape this page does not know.") };
};

export const resolveEntry = (id: string, send: typeof fetch = fetch) =>
  send(`/api/content-approval/queue/${id}/resolve`, { method: "POST", credentials: "same-origin" });

const QueueRoute = () => {
  const [filter, setFilter] = useState<Filter>({ reason: "", lane: "" });
  const [loaded, setLoaded] = useState<Loaded>({ items: [], reasons: [] });
  const refresh = useCallback(() => loadQueue(filter).then(setLoaded), [filter]);
  useEffect(() => void refresh(), [refresh]);
  const { leaving, leave } = useLeaving(setLoaded);
  const resolve = (id: string) =>
    leave(id, async () => {
      await resolveEntry(id);
      return loadQueue(filter);
    });
  return (
    <QueueScreen {...loaded} filter={filter} leaving={leaving} onFilter={setFilter} onResolve={resolve}>
      <ConfidenceRoute />
    </QueueScreen>
  );
};

export const routes: NonNullable<WebPart["routes"]> = [
  { path: "/admin/content-approval", component: QueueRoute },
  { path: "/admin/content-approval/spot-checks", component: SpotChecksRoute },
];
