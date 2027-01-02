import { useTrial } from "@ibbun/ui";
import { t } from "../words.ts";

export const TrialNotice = () =>
  useTrial().active && (
    <aside className="wrap trial-notice" aria-label={t("Trial")}>
      <p>{t("You're trying ibbun. Nothing is saved.")}</p>
      <a href="/signup">{t("Sign up to keep progress")}</a>
    </aside>
  );
