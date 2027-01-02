import { useState } from "react";
import { Button, useTrial } from "@ibbun/ui";
import { t } from "./words.ts";

const FAILED = "The trial could not start. Check your connection and try again.";

export const TryWholeApp = () => {
  const { start } = useTrial();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const enter = async () => {
    setBusy(true);
    setFailed(false);
    await start().catch(() => setFailed(true));
    setBusy(false);
  };
  return (
    <>
      {failed && (
        <p role="alert" className="notice notice--error">
          {t(FAILED)}
        </p>
      )}
      <Button disabled={busy} onClick={() => void enter()}>
        {t("Try the whole app")}
      </Button>
    </>
  );
};
