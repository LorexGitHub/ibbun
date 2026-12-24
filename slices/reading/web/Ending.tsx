import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Attribution, Button, buttonClass } from "@ibbun/ui";
import type { TextView } from "../contract.ts";

export type Finish = {
  read: () => Promise<string | null>;
  back: { to: string; label: string };
};

type Marked = { state: "unread" } | { state: "failed" } | { state: "saved"; next: string | null };

export const Ending = ({ finish, reached, credits }: { finish: Finish; reached: boolean; credits: TextView["credits"] }) => {
  const [marked, setMarked] = useState<Marked>({ state: "unread" });
  const save = () => {
    setMarked({ state: "unread" });
    finish.read().then(
      (next) => setMarked({ state: "saved", next }),
      () => setMarked({ state: "failed" }),
    );
  };
  useEffect(() => {
    if (reached) save();
  }, [reached]);
  return (
    <footer className="reader-end">
      <p className="reader-owari" lang="ja">
        おわり
      </p>
      <div>
        <p>Read. Nothing here is graded.</p>
        {marked.state === "failed" && (
          <p role="alert">
            That you read this could not be saved. <Button onClick={save}>Try again</Button>
          </p>
        )}
        {marked.state === "saved" && marked.next && (
          <Link className={buttonClass({ variant: "primary" })} to={`/reading/texts/${marked.next}`}>
            Next Unread
          </Link>
        )}
        <Link className={buttonClass()} to={finish.back.to}>
          {finish.back.label}
        </Link>
        <Attribution credits={credits} />
      </div>
    </footer>
  );
};
