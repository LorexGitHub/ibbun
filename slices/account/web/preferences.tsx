import { useEffect, useState } from "react";
import type { Preferences, PreferencesChange } from "@ibbun/learner/client";
import { useClient } from "./client.ts";
import { Field, Notice, useOutcome } from "./form.tsx";
import { shows, switchLanguage, type Language } from "./explanations.ts";

type Choice<T> = { value: T; label: string };

const FURIGANA: Choice<Preferences["furigana"]>[] = [
  { value: "mixed", label: "Only on words still new to me" },
  { value: "on", label: "On every word with kanji" },
  { value: "off", label: "Off" },
];

const BATCH_TEXT_EVERY: Choice<Preferences["batchTextEvery"]>[] = [
  { value: 3, label: "A reading text every 3 batches" },
  { value: 5, label: "A reading text every 5 batches" },
];

const Choices = <T extends string | number>({ label, choices, value, save }: { label: string; choices: Choice<T>[]; value: T; save: (value: T) => void }) => (
  <div role="radiogroup" aria-label={label}>
    {choices.map((choice) => (
      <label className="choice" key={choice.value}>
        <input type="radio" name={label} checked={value === choice.value} onChange={() => save(choice.value)} />
        {choice.label}
      </label>
    ))}
  </div>
);

const Check = ({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) => (
  <label className="choice">
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    {label}
  </label>
);

const Explanation = ({ prefs, language, label, save }: { prefs: Preferences; language: Language; label: string; save: (c: PreferencesChange) => void }) => {
  const on = shows(prefs.explanations, language);
  return (
    <Check
      label={label}
      checked={on}
      disabled={on && switchLanguage(prefs.explanations, language, false) === null}
      onChange={(next) => {
        const explanations = switchLanguage(prefs.explanations, language, next);
        if (explanations) save({ explanations });
      }}
    />
  );
};

const Count = ({ label, value, min, max, save }: { label: string; value: number; min: number; max: number; save: (n: number) => void }) => (
  <Field label={label} type="number" min={min} max={max} value={value} onChange={(e) => e.target.value && save(Number(e.target.value))} />
);

export const PreferencesSection = () => {
  const client = useClient();
  const { outcome, run } = useOutcome();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  useEffect(() => {
    void client.preferences().then((r) => r.ok && setPrefs(r.data));
  }, [client]);
  if (!prefs) return null;

  const save = async (change: PreferencesChange) => {
    const result = await client.changePreferences(change);
    if (result.ok) setPrefs(result.data);
    await run(Promise.resolve(result), "Saved.");
  };

  return (
    <fieldset className="account-form" aria-label="Preferences">
      <Choices label="Furigana" choices={FURIGANA} value={prefs.furigana} save={(furigana) => void save({ furigana })} />
      <Explanation prefs={prefs} language="english" label="Show the English translation" save={(c) => void save(c)} />
      <Explanation prefs={prefs} language="japanese" label="Show the Japanese Explanation" save={(c) => void save(c)} />
      <Check label="Turn romaji into kana as I type" checked={prefs.convertRomaji} onChange={(convertRomaji) => void save({ convertRomaji })} />
      <Count label="Grammar Points per Learn batch" value={prefs.batchSize} min={1} max={20} save={(batchSize) => void save({ batchSize })} />
      <Choices label="Reading text" choices={BATCH_TEXT_EVERY} value={prefs.batchTextEvery} save={(batchTextEvery) => void save({ batchTextEvery })} />
      <Notice outcome={outcome} />
    </fieldset>
  );
};
