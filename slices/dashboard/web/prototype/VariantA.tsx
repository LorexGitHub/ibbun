import { useWater } from "@ibbun/ui";
import { comesDueIn } from "../steps.ts";
import { pathRows } from "../path.ts";
import { Levels, PhoneFooter, type VariantProps } from "./shared.tsx";

type Row = { key: string; n: number; what: string; about: string; go: string; href: string; ja?: boolean };

export const VariantA = ({ today, prompts }: VariantProps) => {
  const { due, unread, batchSize, streakDays, levels, nextDue } = today;
  const now = pathRows(levels).find((l) => l.stage === "now");
  const rows: Row[] = [];
  if (due > 0) rows.push({ key: "r", n: due, what: due === 1 ? "Review" : "Reviews", about: prompts.slice(0, 3).map((p) => p.sentence.target).join("　"), go: "Start", href: "/reviews", ja: true });
  if (unread.next) rows.push({ key: "t", n: 1 + unread.more, what: unread.more ? "texts to read" : "text to read", about: `Episode ${unread.next.episode}: ${unread.next.title}`, go: "Read", href: `/reading/texts/${unread.next.id}` });
  rows.push({ key: "l", n: batchSize, what: "new Grammar Points", about: now ? `${now.total - now.known} left at ${now.level}` : "Every level is settled", go: "Learn", href: "/learn" });
  useWater({ low: 0.2, high: 0.44, at: Math.min(due, 30) / 30 });
  return (
    <div className="tide-screen pt pa">
      <div className="pt-sky">
        <div data-tide="sky">
          <header className="pa-head">
            <h1>{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</h1>
            {streakDays > 0 && <p>{streakDays} {streakDays === 1 ? "day" : "days"} in a row</p>}
          </header>
          <ol className="pa-run">
            {rows.map((r) => (
              <li key={r.key}>
                <a href={r.href}>
                  <span className="pa-n">{r.n}</span>
                  <span className="pa-what">
                    <b>{r.what}</b>
                    <small lang={r.ja ? "ja" : undefined}>{r.about}</small>
                  </span>
                  <span className="pa-go">{r.go} <span aria-hidden>→</span></span>
                </a>
              </li>
            ))}
          </ol>
          <PhoneFooter />
        </div>
      </div>
      <div className="pt-bed" data-tide="seabed">
        {due === 0 && nextDue && <p className="pa-sunk">Reviews are done. The next come due {comesDueIn(nextDue, new Date())}.</p>}
        <Levels levels={levels} />
      </div>
    </div>
  );
};
