import { buttonClass, STILL, useWater } from "@ibbun/ui";
import { useEffect, useRef, useState } from "react";
import { comesDueIn } from "../steps.ts";
import { Levels, PhoneFooter, type VariantProps } from "./shared.tsx";

const SAMPLE_WEEK = [9, 14, 6, 17, 8, 11];
const dayName = (i: number, weekday: "short" | "long") => new Date(Date.now() + i * 86_400_000).toLocaleDateString("en-GB", { weekday });

// Monotone cubic, so the water never dips below or rises above the real values of the days.
const curve = (xs: number[], ys: number[]) => {
  const d = ys.slice(1).map((y, i) => (y - ys[i]!) / (xs[i + 1]! - xs[i]!));
  const m = ys.map((_, i) => (i === 0 || i === ys.length - 1 || d[i - 1]! * d[i]! <= 0 ? 0 : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!)));
  return (x: number) => {
    if (x <= xs[0]!) return ys[0]!;
    const i = xs.findIndex((_, k) => k < xs.length - 1 && x <= xs[k + 1]!);
    if (i < 0) return ys.at(-1)!;
    const h = xs[i + 1]! - xs[i]!;
    const t = (x - xs[i]!) / h;
    return (2 * t ** 3 - 3 * t ** 2 + 1) * ys[i]! + (t ** 3 - 2 * t ** 2 + t) * h * m[i]! + (3 * t ** 2 - 2 * t ** 3) * ys[i + 1]! + (t ** 3 - t ** 2) * h * m[i + 1]!;
  };
};

const useWeekSea = (week: number[]) => {
  const svg = useRef<SVGSVGElement>(null);
  const plot = useRef<HTMLOListElement>(null);
  const target = useRef(week);
  target.current = week;
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shown = week.map(() => 0);
    let id = 0;
    const frame = (now: number) => {
      const box = plot.current!.getBoundingClientRect();
      const counts = [...plot.current!.querySelectorAll("b")];
      const head = counts[0]!.offsetHeight + 16;
      const max = Math.max(20, ...target.current);
      target.current.forEach((v, i) => { shown[i] = still ? v : shown[i]! + (v - shown[i]!) * 0.06; });
      const heights = shown.map((v) => (v / max) * Math.max(20, box.height - head));
      const xs = shown.map((_, i) => box.left + ((i + 0.5) * box.width) / shown.length);
      const at = curve(xs, heights.map((h) => box.bottom - h));
      const t = still ? 0 : now / 1000;
      const line = (lift: number, phase: number) => {
        let path = `M0 ${innerHeight}`;
        for (let x = 0; x <= innerWidth + 8; x += 8) path += ` L${x} ${(at(x) - lift + 3 * Math.sin(x * 0.012 + t * 0.9 + phase)).toFixed(1)}`;
        return `${path} L${innerWidth + 8} ${innerHeight} Z`;
      };
      svg.current!.setAttribute("viewBox", `0 0 ${innerWidth} ${innerHeight}`);
      svg.current!.children[0]!.setAttribute("d", line(9, 1.7));
      svg.current!.children[1]!.setAttribute("d", line(0, 0));
      counts.forEach((el, i) => { el.style.bottom = `${heights[i]! + 14}px`; });
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, []);
  return { svg, plot };
};

export const VariantC = ({ today }: VariantProps) => {
  const { due, unread, batchSize, streakDays, levels, nextDue } = today;
  const [learning, setLearning] = useState(false);
  useWater(STILL);
  const ahead = due === 0 && !nextDue ? SAMPLE_WEEK.map(() => 0) : SAMPLE_WEEK;
  const week = [due, ...ahead].map((n, i) => n + (learning && i === 1 ? batchSize : 0));
  const { svg, plot } = useWeekSea(week);
  const peak = Math.max(...ahead);
  const highTide = `${peak} Reviews come due then.`;
  const restarts = due === 0 && nextDue ? `Nothing is due for now. The next Reviews come ${comesDueIn(nextDue, new Date())}.` : "";
  const forecast = peak > 0 ? restarts || highTide : "Learn a batch and the water starts to rise.";
  const line = learning ? `Learning ${batchSize} more adds ${batchSize} Reviews to tomorrow.` : forecast;
  const preview = { onPointerEnter: () => setLearning(true), onPointerLeave: () => setLearning(false), onFocus: () => setLearning(true), onBlur: () => setLearning(false) };
  return (
    <div className="tide-screen pt pc">
      <svg ref={svg} className="pc-sea" aria-hidden="true"><path /><path /></svg>
      <div className="pc-head">
        <h1>{peak > 0 ? `Next high tide: ${dayName(ahead.indexOf(peak) + 1, "long")}` : "Still water"}</h1>
        <p aria-live="polite">{line}{!learning && streakDays > 0 && ` ${streakDays} ${streakDays === 1 ? "day" : "days"} in a row.`}</p>
      </div>
      <ol ref={plot} className="pc-plot" aria-label="Reviews due over the next seven days">
        {week.map((n, i) => (
          <li key={i}>
            <b>{n}</b>
            <span>{i === 0 ? "Today" : dayName(i, "short")}</span>
          </li>
        ))}
      </ol>
      <div className="pt-bed">
        <div className="pt-actions">
          {due > 0 && <a className={buttonClass({ variant: "primary", big: true })} href="/reviews">Start Reviews <span aria-hidden>→</span></a>}
          <a className={buttonClass(due > 0 ? { big: true } : { variant: "primary", big: true })} href="/learn" {...preview}>Learn {batchSize} new</a>
          {unread.next && <a className={buttonClass({ big: true })} href={`/reading/texts/${unread.next.id}`}>Read episode {unread.next.episode}</a>}
        </div>
        <Levels levels={levels} />
        <PhoneFooter />
      </div>
    </div>
  );
};
