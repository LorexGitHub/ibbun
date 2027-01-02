import { Fragment } from "react";
import { rich, t } from "./words.ts";

export const DictionaryCredit = () => (
  <p className="dictionary-credit">
    {rich("This app uses the {jmdict}, {kanjidic} and {kradfile} dictionary files. These files are the property of the {group}, and are used in conformance with the Group’s {licence}.", {
      jmdict: <a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project">JMdict</a>,
      kanjidic: <a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project">KANJIDIC2</a>,
      kradfile: <a href="https://www.edrdg.org/krad/kradinf.html">KRADFILE</a>,
      group: <a href="https://www.edrdg.org/">Electronic Dictionary Research and Development Group</a>,
      licence: <a href="https://www.edrdg.org/edrdg/licence.html">{t("licence")}</a>,
    })}
  </p>
);

export type Credit = { text: string; href?: string };

export const Attribution = ({ credits }: { credits: readonly Credit[] }) =>
  credits.length === 0 ? null : (
    <p className="attribution">
      {t("Credit:")}{" "}
      {credits.map((credit, i) => (
        <Fragment key={i}>
          {i > 0 && " · "}
          {credit.href ? <a href={credit.href}>{credit.text}</a> : credit.text}
        </Fragment>
      ))}
    </p>
  );
