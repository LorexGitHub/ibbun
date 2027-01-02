import { DictionaryCredit, TableScreen, ThemePicker } from "@ibbun/ui";
import { ActiveLevelsSection } from "./levels.tsx";
import { Paper, useLearner } from "./paper.tsx";
import { PreferencesSection } from "./preferences.tsx";

export const Settings = () => {
  const learner = useLearner();
  if (!learner) return null;
  return (
    <TableScreen>
      <h1 className="settings-title">Settings</h1>
      <div className="settings">
        <Paper title="Look" wide>
          <ThemePicker />
        </Paper>
        <Paper title="Study" wide>
          <ActiveLevelsSection />
          <PreferencesSection />
        </Paper>
        <Paper title="Credits" wide>
          <DictionaryCredit />
          <a href="/credits">All sources and licences</a>
        </Paper>
      </div>
    </TableScreen>
  );
};
