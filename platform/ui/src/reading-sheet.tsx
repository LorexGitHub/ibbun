import { useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";

const KEY = "ibbun.reading";
const SIDEWAYS = "sideways";
const END_ROOM_PX = 24;

const savedUpright = () => {
  try {
    return localStorage.getItem(KEY) !== SIDEWAYS;
  } catch {
    return true;
  }
};

export const useUpright = () => {
  const [upright, setUpright] = useState(savedUpright);
  const choose = (next: boolean) => {
    setUpright(next);
    try {
      localStorage.setItem(KEY, next ? "upright" : SIDEWAYS);
    } catch {
      return;
    }
  };
  return [upright, choose] as const;
};

type Scroller = Pick<HTMLElement, "scrollLeft" | "scrollTop" | "scrollWidth" | "scrollHeight" | "clientWidth" | "clientHeight">;

const roomOf = (sheet: Scroller, upright: boolean) => (upright ? sheet.scrollWidth - sheet.clientWidth : sheet.scrollHeight - sheet.clientHeight);

const placeOf = (sheet: Scroller, upright: boolean) => (upright ? -sheet.scrollLeft : sheet.scrollTop);

const moveTo = (sheet: Scroller, upright: boolean, place: number) => {
  sheet.scrollLeft = upright ? -place : 0;
  sheet.scrollTop = upright ? 0 : place;
};

const middle = (box: DOMRect) => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });

export const centreInSheet = (word: Element) => {
  const sheet = word.closest(".reading-sheet")!;
  const [from, to] = [middle(sheet.getBoundingClientRect()), middle(word.getBoundingClientRect())];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  sheet.scrollBy({ left: to.x - from.x, top: to.y - from.y, behavior: still ? "auto" : "smooth" });
};

type SheetProps = { label: string; upright: boolean; onEnd?: () => void; children: ReactNode };

export const ReadingSheet = ({ label, upright, onEnd, children }: SheetProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const share = useRef(0);
  const ended = useRef(false);

  const measure = () => {
    const sheet = ref.current!;
    const room = roomOf(sheet, upright);
    const place = placeOf(sheet, upright);
    share.current = room > 0 ? place / room : 0;
    if (ended.current || room - place > END_ROOM_PX) return;
    ended.current = true;
    onEnd?.();
  };

  useLayoutEffect(() => {
    const sheet = ref.current!;
    moveTo(sheet, upright, share.current * roomOf(sheet, upright));
  }, [upright]);

  useEffect(measure);

  useEffect(() => {
    if (!upright) return;
    const sheet = ref.current!;
    const turn = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      sheet.scrollLeft -= event.deltaY;
    };
    sheet.addEventListener("wheel", turn, { passive: false });
    return () => sheet.removeEventListener("wheel", turn);
  }, [upright]);

  return (
    <div ref={ref} className="reading-sheet" role="region" aria-label={label} tabIndex={0} data-upright={upright} onScroll={measure}>
      {children}
    </div>
  );
};

type TextButtonProps = HTMLAttributes<HTMLSpanElement> & { onPress: () => void };

export const TextButton = ({ onPress, ...rest }: TextButtonProps) => {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onPress();
  };
  return <span {...rest} role="button" tabIndex={0} onClick={onPress} onKeyDown={onKeyDown} />;
};

export const Switch = ({ label, on, onFlip }: { label: string; on: boolean; onFlip: (on: boolean) => void }) => (
  <button type="button" role="switch" className="sheet-switch" aria-checked={on} onClick={() => onFlip(!on)}>
    {label}
    <i aria-hidden="true" />
  </button>
);

export const SheetPanel = ({ children, done }: { children: ReactNode; done?: ReactNode }) => (
  <div className="sheet-panel">
    <div className="sheet-aside">{children}</div>
    {done}
  </div>
);

export const SheetScreen = ({ sheet, panel }: { sheet: ReactNode; panel: ReactNode }) => (
  <div className="mat-screen sheet-screen">
    <div className="sheet-place">{sheet}</div>
    <div className="mat-panel">{panel}</div>
  </div>
);
