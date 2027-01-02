import { DictionaryCredit, LANGUAGES, setLanguage, TableScreen, ThemePicker, useLanguage } from "@ibbun/ui";
import { ActiveLevelsSection } from "./levels.tsx";
import { Paper, useLearner } from "./paper.tsx";
import { PreferencesSection } from "./preferences.tsx";
import { t } from "./words.ts";

const LanguageChoice = () => {
  const chosen = useLanguage();
  return (
    <div className="account-form">
      <h3>{t("Language of the app")}</h3>
      <div role="radiogroup" aria-label={t("Language of the app")} className="segments">
        {LANGUAGES.map(({ key, name }) => (
          <label key={key} lang={key}>
            <input type="radio" name="language" checked={chosen === key} onChange={() => setLanguage(key)} />
            {name}
          </label>
        ))}
      </div>
      <p>{t("Meanings and translations stay in English.")}</p>
    </div>
  );
};

export const Settings = () => {
  const learner = useLearner();
  if (!learner) return null;
  return (
    <TableScreen>
      <h1 className="settings-title">{t("Settings")}</h1>
      <div className="settings">
        <Paper title={t("Look")} wide>
          <ThemePicker />
          <LanguageChoice />
        </Paper>
        <Paper title={t("Study")} wide>
          <ActiveLevelsSection />
          <PreferencesSection />
        </Paper>
        <Paper title={t("Credits")} wide>
          <DictionaryCredit />
          <a href="/credits">{t("All sources and licences")}</a>
        </Paper>
      </div>
    </TableScreen>
  );
};
