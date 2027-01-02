import { setLanguage, useLanguage } from "./language.ts";
import { t } from "./words.ts";

export const LanguageSwitch = () => {
  const chosen = useLanguage();
  const other = chosen === "ja" ? "en" : "ja";
  return (
    <button type="button" className="language-switch" role="switch" aria-checked={chosen === "ja"} aria-label="日本語" title={t("Language")} onClick={() => setLanguage(other)}>
      <span lang="en" data-on={chosen === "en" || undefined}>
        EN
      </span>
      <span lang="ja" data-on={chosen === "ja" || undefined}>
        日
      </span>
    </button>
  );
};
