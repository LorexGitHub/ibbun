import { useState } from "react";
import { Button } from "@ibbun/ui";
import { t } from "./words.ts";

export const Done = ({ onRead, onDone }: { onRead: () => Promise<unknown>; onDone: () => void }) => {
  const [saving, setSaving] = useState<"not yet" | "now" | "failed">("not yet");
  const finish = () => {
    setSaving("now");
    onRead().then(onDone, () => setSaving("failed"));
  };
  return (
    <>
      {saving === "failed" && <p role="alert">{t("That you read this could not be saved. Tap Done again.")}</p>}
      <Button variant="primary" disabled={saving === "now"} onClick={finish}>
        {t("Done")}
      </Button>
    </>
  );
};
