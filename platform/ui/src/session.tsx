import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const COUNT = "session-count";
const TITLE = "session-title";

export const SessionCountSlot = () => <span id={COUNT} className="session-count" />;

export const SessionTitleSlot = () => <div id={TITLE} className="session-title" />;

const InSlot = ({ id, children }: { id: string; children: ReactNode }) => {
  const [slot, setSlot] = useState<Element | null>(null);
  useEffect(() => setSlot(document.getElementById(id)), []);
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

export const useLeaveBy = (to: string, label: string) => {
  const leaveBy = useContext(WayOutContext);
  useEffect(() => {
    leaveBy({ to, label });
    return () => leaveBy(null);
  }, [leaveBy, to, label]);
};

export const SlotContext = createContext<(name: string) => ReactNode>(() => null);

export const WidgetSlot = ({ name }: { name: string }) => useContext(SlotContext)(name);
