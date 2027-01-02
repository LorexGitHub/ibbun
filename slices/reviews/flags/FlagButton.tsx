import { useState } from "react";
import { Button } from "@ibbun/ui";
import type { Facet, SubmitResponse } from "../contract.ts";
import type { FlagRequest } from "./contract.ts";
import { t } from "../web/words.ts";


export type Flag = (request: FlagRequest) => Promise<void>;

export const flaggableFacet = (result: SubmitResponse, revealed: boolean): Facet | null => {
  const wrong = revealed ? undefined : result.facets.find((f) => f.outcome === "fail");
  return wrong === undefined ? null : wrong.facet;
};

export const flagAnswer: Flag = async (request) => {
  const response = await fetch("/api/reviews/flag", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error(response.statusText);
};

type State = "idle" | "sending" | "sent" | "failed";

export const FlagButton = ({ request, flag }: { request: FlagRequest; flag: Flag }) => {
  const [state, setState] = useState<State>("idle");
  const send = () => {
    setState("sending");
    flag(request).then(
      () => setState("sent"),
      () => setState("failed"),
    );
  };
  if (state === "sent") return <p role="status">{t("Thanks, we will check your answer. This Review stays as graded.")}</p>;
  return (
    <>
      <Button disabled={state === "sending"} onClick={send}>
        {t("My answer was right")}
      </Button>
      {state === "failed" && <p role="alert">{t("Could not send the flag. Try again.")}</p>}
    </>
  );
};
