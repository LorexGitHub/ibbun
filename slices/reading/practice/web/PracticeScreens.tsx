import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button, State, TableScreen } from "@ibbun/ui";
import { SHOWCASE_NO_PRACTICE, type JlptLevel } from "@ibbun/shared";
import { ANY, LENGTHS, PASSAGE_TYPES, TOPICS, type Library, type PracticeOptions, type PracticeResult } from "../contract.ts";
import { Shown, TextShown, useLoaded } from "../../web/screens.tsx";
import "../../web/reading.css";
import { generate, loadLibrary, loadOptions, loadPracticeText } from "./practice-client.ts";
import { message, t } from "../../web/words.ts";

const LENGTH_LABEL = { short: "Short", medium: "Medium", exam: "Exam length" } as const;

type Outcome = Exclude<PracticeResult, { status: "ready" }> | { status: "failed" } | null;

const NOTICES = {
  limit: "Try again tomorrow.",
  showcase: SHOWCASE_NO_PRACTICE,
  waiting: "Your text is still being made. It will appear in your library when it is ready.",
  failed: "Could not start your text. Try again.",
};

const Notice = ({ outcome }: { outcome: Outcome }) => {
  if (outcome) return <p role="status">{message(NOTICES[outcome.status])}</p>;
  return null;
};

const GenerateForm = ({ options, onOutcome }: { options: PracticeOptions; onOutcome: (outcome: Outcome) => void }) => {
  const navigate = useNavigate();
  const [level, setLevel] = useState<JlptLevel>(options.clearedLevels[0]!);
  const [passageType, setPassageType] = useState(ANY);
  const [length, setLength] = useState<(typeof LENGTHS)[number]>("short");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    onOutcome(null);
    try {
      const result = await generate({ level, passageType, length, ...(topic && { topic: topic as (typeof TOPICS)[number] }) });
      if (result.status === "ready") return navigate(`/reading/practice/${result.id}`);
      onOutcome(result);
    } catch {
      onOutcome({ status: "failed" });
    } finally {
      setBusy(false);
    }
  };

  if (options.remaining === 0) return <p>{t("You have used today's practice texts. Try again tomorrow.")}</p>;
  return (
    <form className="paper" onSubmit={(e) => (e.preventDefault(), void submit())}>
      <label>
        {t("Level")}
        <select value={level} onChange={(e) => (setLevel(e.target.value as JlptLevel), setPassageType(ANY))}>
          {options.clearedLevels.map((l) => <option key={l}>{l}</option>)}
        </select>
      </label>
      <label>
        {t("Passage type")}
        <select value={passageType} onChange={(e) => setPassageType(e.target.value)}>
          <option value={ANY}>{t("Any")}</option>
          {PASSAGE_TYPES[level].map((p) => <option key={p} value={p}>{message(p)}</option>)}
        </select>
      </label>
      <label>
        {t("Length")}
        <select value={length} onChange={(e) => setLength(e.target.value as typeof length)}>
          {LENGTHS.map((l) => <option key={l} value={l}>{t(LENGTH_LABEL[l])}</option>)}
        </select>
      </label>
      <label>
        {t("Topic")}
        <select value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">{t("Any")}</option>
          {TOPICS.map((about) => <option key={about}>{about}</option>)}
        </select>
      </label>
      <p>{t("{n} left in the next 24 hours.", { n: options.remaining })}</p>
      <Button type="submit" variant="primary" disabled={busy}>{busy ? t("Writing your text…") : t("Generate")}</Button>
    </form>
  );
};

const LibraryList = ({ library }: { library: Library }) => (
  <>
    {library.texts.length === 0 && <State heading={3} inline title={t("Nothing here yet")} note={t("Texts you generate are kept here.")} />}
    <ul>
      {library.texts.map((text) => (
        <li key={text.id}>
          {text.title ? <Link to={`/reading/practice/${text.id}`} lang="ja">{text.title}</Link> : <span>{t("Still being made")}</span>}
          <small>
            {text.level}, {message(text.passageType)}
            {text.topic && <>, <span lang="ja">{text.topic}</span></>}
          </small>
        </li>
      ))}
    </ul>
  </>
);

export const PracticeScreen = () => {
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [round, setRound] = useState(0);
  const options = useLoaded(loadOptions, `options:${round}`);
  const library = useLoaded(loadLibrary, `library:${round}`);
  return (
    <TableScreen>
    <section className="practice-texts">
      <h1>{t("Practice texts")}</h1>
      <Shown loaded={options} inline>
        {(o) =>
          o.clearedLevels.length === 0 ? (
            <p>{t("Practice texts open once you know every Grammar Point of a JLPT level.")}</p>
          ) : (
            <GenerateForm options={o} onOutcome={(result) => (setOutcome(result), result && setRound((r) => r + 1))} />
          )
        }
      </Shown>
      <Notice outcome={outcome} />
      <section aria-labelledby="practice-library" className="paper practice-library">
        <h2 id="practice-library">{t("Your library")}</h2>
        <Shown loaded={library} inline>
          {(l) => <LibraryList library={l} />}
        </Shown>
      </section>
    </section>
    </TableScreen>
  );
};

export const PracticeTextScreen = () => {
  const { id = "" } = useParams();
  return <TextShown loaded={useLoaded(() => loadPracticeText(id), `practice:${id}`)} way={{ to: "/reading/practice", label: t("Practice texts") }} />;
};
