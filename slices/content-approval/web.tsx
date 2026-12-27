import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { WebPart } from "@ibbun/slice";
import { Button, State, TableScreen } from "@ibbun/ui";
import { ConfidenceRoute } from "./confidence/confidence-row.tsx";
import { useLeaving } from "./leaving.ts";
import { SpotChecksRoute } from "./sampling/spot-checks.tsx";
import { QueueWire, readWire, type QueueItem } from "./src/wire.ts";
import "./approval.css";

export type { QueueItem };
export type Lane = QueueItem["lane"];
export type Filter = { reason: string; lane: string };

const LANE_NOTE: Record<Lane, string> = {
  supervisor: "Operational: goes straight to the supervisor.",
  reviewer: "Content: the reviewer agent decides, the supervisor samples.",
};

const REASON_IN_WORDS = new Map([
  ["escalated", "Escalated by the reviewer"],
  ["answer flag", "Answer flagged by a Learner"],
]);

const reasonName = (reason: string) => REASON_IN_WORDS.get(reason) ?? reason.charAt(0).toUpperCase() + reason.slice(1);

const Entry = ({ item, leaving, onResolve }: { item: QueueItem; leaving: boolean; onResolve: (id: string) => void }) => (
  <li data-leaving={leaving || undefined}>
    <div>
      <p>
        <strong>{reasonName(item.reason)}</strong>
      </p>
      <p>{LANE_NOTE[item.lane]}</p>
      <p>
        {item.recordId && <>Record {item.recordId}. </>}
        {item.generationRequestId && <>Generation Request {item.generationRequestId}. </>}
        {new Date(item.at).toLocaleString()}
      </p>
      {item.detail != null && <pre>{JSON.stringify(item.detail, null, 2)}</pre>}
    </div>
    <Button variant="primary" disabled={leaving} onClick={() => onResolve(item.id)}>
      Resolve
    </Button>
  </li>
);

const Filters = ({ reasons, filter, onFilter }: { reasons: string[]; filter: Filter; onFilter: (next: Filter) => void }) => (
  <div className="approval-fields">
    <label>
      Reason
      <select value={filter.reason} onChange={(e) => onFilter({ ...filter, reason: e.target.value })}>
        <option value="">All</option>
        {reasons.map((r) => (
          <option key={r} value={r}>
            {reasonName(r)}
          </option>
        ))}
      </select>
    </label>
    <label>
      Lane
      <select value={filter.lane} onChange={(e) => onFilter({ ...filter, lane: e.target.value })}>
        <option value="">All</option>
        <option value="supervisor">Supervisor</option>
        <option value="reviewer">Reviewer</option>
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
        <h1>Content Approval</h1>
        <a href="/admin/content-approval/spot-checks">Spot-checks</a>
        <p>Drafts wait here before a Learner sees them.</p>
      </header>
      <section className="approval-paper" aria-label="Content Approval queue">
        <h2>Waiting for you</h2>
        <Filters reasons={reasons} filter={filter} onFilter={onFilter} />
        {error && <p role="alert">{error}</p>}
        {!error && items.length === 0 && <State inline heading={3} title="Nothing is waiting." note="Escalated reviews and failed generation land here." />}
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
  if (!response.ok) return { items: [], reasons: [], error: response.status === 403 ? "Supervisors only." : "Could not load the queue." };
  const body = await readWire(response, QueueWire);
  return body ? { items: body.entries, reasons: [...body.reasons] } : { items: [], reasons: [], error: "The queue answered in a shape this page does not know." };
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
  { path: "/admin/content-approval", component: QueueRoute, look: "karuta" },
  { path: "/admin/content-approval/spot-checks", component: SpotChecksRoute, look: "karuta" },
];
