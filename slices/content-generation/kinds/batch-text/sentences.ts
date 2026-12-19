const OPEN = "「『（(";
const CLOSE = "」』）)";
const END = "。！？!?";
const QUOTE_TAIL = "とっ";

type Scan = { out: string[]; current: string; depth: number; ended: boolean; quoted: boolean };

const cut = (scan: Scan): void => {
  if (scan.current.trim()) scan.out.push(scan.current.trim());
  Object.assign(scan, { current: "", ended: false, quoted: false });
};

const continuesQuote = (scan: Scan, char: string): boolean => scan.quoted && QUOTE_TAIL.includes(char);

const startsNext = (scan: Scan, char: string): boolean => scan.ended && !CLOSE.includes(char) && !END.includes(char);

const take = (scan: Scan, char: string, previous: string): void => {
  const closes = CLOSE.includes(char);
  scan.current += char;
  if (OPEN.includes(char)) scan.depth++;
  if (closes) scan.depth = Math.max(0, scan.depth - 1);
  if (scan.depth !== 0) return;
  if (END.includes(char)) scan.ended = true;
  if (closes && END.includes(previous)) Object.assign(scan, { ended: true, quoted: true });
};

export const sentencesOf = (text: string): string[] => {
  const scan: Scan = { out: [], current: "", depth: 0, ended: false, quoted: false };
  const chars = [...text];
  for (const [i, char] of chars.entries()) {
    if (char === "\n") cut(scan);
    else {
      if (startsNext(scan, char)) continuesQuote(scan, char) ? (scan.ended = false) : cut(scan);
      take(scan, char, chars[i - 1] ?? "");
    }
  }
  cut(scan);
  return scan.out;
};
