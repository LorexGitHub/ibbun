import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const COUNT = "session-count";
const TITLE = "session-title";

export const SessionCountSlot = () => <span id={COUNT} className="session-count" />;

export const SessionTitleSlot = () => <div id={TITLE} className="session-title" />;

const InSlot = ({ id, children }: { id: string; children: ReactNode }) => {
  const [slot, setSlot] = useState<Element | null>(null);
  // why: the bar can gain its slot after this mounts, when a session begins on the page it started from
  useLayoutEffect(() => setSlot(document.getElementById(id)));
  return slot ? createPortal(children, slot) : children;
};

export const SessionCount = ({ at, of }: { at: number; of: number }) => (
  <InSlot id={COUNT}>
    {at} / {of}
  </InSlot>
);

export const SessionTitle = ({ children }: { children: ReactNode }) => <InSlot id={TITLE}>{children}</InSlot>;

export type WayOut = { to: string; label: string };

export const WayOutContext = createContext<(way: WayOut | null) => void>(() => undefined);

export const useLeaveBy = (way: WayOut | null) => {
  const leaveBy = useContext(WayOutContext);
  useEffect(() => {
    leaveBy(way);
    return () => leaveBy(null);
  }, [leaveBy, way?.to, way?.label]);
};

export const SlotContext = createContext<(name: string) => ReactNode>(() => null);

export const WidgetSlot = ({ name }: { name: string }) => useContext(SlotContext)(name);
