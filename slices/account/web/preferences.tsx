import { useEffect, useRef, useState } from "react";
import type { Preferences, PreferencesChange } from "@ibbun/learner/client";
import { useClient } from "./client.ts";
import { Field, Notice, useOutcome } from "./form.tsx";
import { shows, switchLanguage, type Language } from "./explanations.ts";
import { t } from "./words.ts";

const FURIGANA = [
  { value: "mixed", label: "New words" },
  { value: "on", label: "Every kanji" },
  { value: "off", label: "Off" },
] as const satisfies readonly { value: Preferences["furigana"]; label: string }[];

const BATCH_TEXT_EVERY = [
  { value: 3, label: "Every 3 batches" },
  { value: 5, label: "Every 5 batches" },
] as const satisfies readonly { value: Preferences["batchTextEvery"]; label: string }[];

type Choice<T> = { value: T; label: (typeof FURIGANA)[number]["label"] | (typeof BATCH_TEXT_EVERY)[number]["label"] };

const Choices = <T extends string | number>({ label, choices, value, save }: { label: string; choices: readonly Choice<T>[]; value: T; save: (value: T) => void }) => (
  <div className="account-form">
    <h3>{label}</h3>
    <div role="radiogroup" aria-label={label} className="segments">
      {choices.map((choice) => (
        <label key={choice.value}>
          <input type="radio" name={label} checked={value === choice.value} onChange={() => save(choice.value)} />
          {t(choice.label)}
        </label>
      ))}
    </div>
  </div>
);

const Check = ({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) => (
  <label className="switch">
    {label}
    <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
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

const DailyLimit = ({ label, value, max, save }: { label: string; value: number | null; max: number; save: (limit: number | null) => void }) => {
  const [typed, setTyped] = useState(value === null ? "" : String(value));
  return (
    <Field
      label={label}
      type="number"
      min={1}
      max={max}
      placeholder={t("No limit")}
      value={typed}
      onChange={({ target }) => {
        setTyped(target.value);
        // why: a number field reads "" while its text is not a number, and "" means no limit
        if (!target.validity.badInput) save(target.value === "" ? null : Number(target.value));
      }}
    />
  );
};

export const PreferencesSection = () => {
  const client = useClient();
  const { outcome, run } = useOutcome();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  useEffect(() => {
    void client.preferences().then((r) => r.ok && setPrefs(r.data));
  }, [client]);
  const saves = useRef<Promise<void>>(Promise.resolve());
  if (!prefs) return null;

  const send = async (change: PreferencesChange) => {
    const result = await client.changePreferences(change);
    if (result.ok) setPrefs(result.data);
    await run(Promise.resolve(result), t("Saved."));
  };
  const save = (change: PreferencesChange) => (saves.current = saves.current.then(() => send(change)));

  return (
    <fieldset className="account-form" aria-label={t("Preferences")}>
      <Choices label={t("Furigana")} choices={FURIGANA} value={prefs.furigana} save={(furigana) => void save({ furigana })} />
      <Choices label={t("A new story")} choices={BATCH_TEXT_EVERY} value={prefs.batchTextEvery} save={(batchTextEvery) => void save({ batchTextEvery })} />
      <Explanation prefs={prefs} language="english" label={t("Show the English translation")} save={(c) => void save(c)} />
      <Explanation prefs={prefs} language="japanese" label={t("Show the Japanese explanation")} save={(c) => void save(c)} />
      <Check label={t("Turn romaji into kana as I type")} checked={prefs.convertRomaji} onChange={(convertRomaji) => void save({ convertRomaji })} />
      <Count label={t("Cards in a Learn batch")} value={prefs.batchSize} min={1} max={20} save={(batchSize) => void save({ batchSize })} />
      <DailyLimit label={t("New cards a day")} value={prefs.newPerDay} max={100} save={(newPerDay) => void save({ newPerDay })} />
      <DailyLimit label={t("Reviews a day")} value={prefs.reviewsPerDay} max={1000} save={(reviewsPerDay) => void save({ reviewsPerDay })} />
      <Notice outcome={outcome} />
    </fieldset>
  );
};
