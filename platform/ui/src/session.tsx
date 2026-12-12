import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const SLOT = "session-count";

export const SessionCountSlot = () => <span id={SLOT} className="session-count" />;

export const SessionCount = ({ at, of }: { at: number; of: number }) => {
  const [slot, setSlot] = useState<Element | null>(null);
  useEffect(() => setSlot(document.getElementById(SLOT)), []);
  const count = (
    <>
      {at} / {of}
    </>
  );
  return slot ? createPortal(count, slot) : count;
};
