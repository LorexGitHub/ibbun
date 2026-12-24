import { useRef, useState } from "react";
import { Button, useTrial } from "@ibbun/ui";

const FAILED = "The trial could not start. Check your connection and try again.";

export const TryWholeApp = () => {
  const { start } = useTrial();
  const dialog = useRef<HTMLDialogElement>(null);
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
      <Button onClick={() => dialog.current!.showModal()}>Try the whole app</Button>
      <dialog ref={dialog} className="try-dialog" aria-labelledby="try-title">
        <h2 id="try-title">Try without an account?</h2>
        <p>
          You're trying ibbun without an account. Nothing you do is saved: when you close or reload the page, your progress is gone. Sign up any time to keep it.
        </p>
        {failed && (
          <p role="alert" className="notice notice--error">
            {FAILED}
          </p>
        )}
        <div className="account-links">
          <Button variant="primary" disabled={busy} onClick={() => void enter()}>
            Try without saving
          </Button>
          <Button onClick={() => dialog.current!.close()}>Cancel</Button>
        </div>
      </dialog>
    </>
  );
};
