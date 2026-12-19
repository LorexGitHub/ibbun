const OPEN = "「『（(";
const CLOSE = "」』）)";
const END = "。！？!?";
const QUOTE_TAIL = "とっ";

type Ended = "none" | "stop" | "quote";
type Scan = { out: string[]; current: string; depth: number; ended: Ended };

const cut = (scan: Scan): void => {
  if (scan.current.trim()) scan.out.push(scan.current.trim());
  Object.assign(scan, { current: "", ended: "none" });
};

const startsNext = (scan: Scan, char: string): boolean => scan.ended !== "none" && !CLOSE.includes(char) && !END.includes(char);

const take = (scan: Scan, char: string, previous: string): void => {
  const closes = CLOSE.includes(char);
  scan.current += char;
  if (OPEN.includes(char)) scan.depth++;
  if (closes) scan.depth = Math.max(0, scan.depth - 1);
  if (scan.depth !== 0) return;
  if (END.includes(char)) scan.ended = "stop";
  if (closes && END.includes(previous)) scan.ended = "quote";
};

export const sentencesOf = (text: string): string[] => {
  const scan: Scan = { out: [], current: "", depth: 0, ended: "none" };
  let previous = "";
  for (const char of text) {
    if (char === "\n") cut(scan);
    else {
      if (startsNext(scan, char)) {
        if (scan.ended === "quote" && QUOTE_TAIL.includes(char)) scan.ended = "none";
        else cut(scan);
      }
      take(scan, char, previous);
    }
    previous = char;
  }
  cut(scan);
  return scan.out;
};
