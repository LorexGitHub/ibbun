import { useTrial } from "@ibbun/ui";

export const TrialNotice = () =>
  useTrial().active && (
    <aside className="wrap trial-notice" aria-label="Trial">
      <p>You're trying ibbun. Nothing is saved.</p>
      <a href="/signup">Sign up to keep progress</a>
    </aside>
  );
