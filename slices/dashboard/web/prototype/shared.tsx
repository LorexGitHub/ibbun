import { Footer } from "@ibbun/ui";
import { Link } from "react-router";
import type { Today } from "../../contract.ts";
import { levelHref } from "../doors.ts";
import { pathRows } from "../path.ts";

export type Prompt = { exampleId: string; sentence: { before: string; target: string; after: string }; translationEn: string | null; hint: string | null };
export type VariantProps = { today: Today; prompts: Prompt[] };

export const Levels = ({ levels }: { levels: Today["levels"] }) => (
  <nav className="pt-levels" aria-label="Your levels">
    {pathRows(levels).map((l) => (
      <Link key={l.level} to={levelHref(l.level)}>
        <b>{l.level}</b>
        <span className="pt-meter" aria-hidden><i style={{ width: `${l.percent}%` }} /></span>
        <small>{l.known > 0 ? <>{l.known}<span> of {l.total} Known</span></> : <><span>not started</span><em>0</em></>}</small>
      </Link>
    ))}
  </nav>
);

export const PhoneFooter = () => <div className="pt-phone-footer"><Footer /></div>;
