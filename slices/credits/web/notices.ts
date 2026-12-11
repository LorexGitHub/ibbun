/** Text the Credits page carries that no source row can: the level note, the Waller and stephenmk credits. */
export const LEVEL_NOTE =
  "Every JLPT level shown here is an estimate. The JLPT has published no official vocabulary, kanji or grammar lists since 2010, so the levels come from community lists.";

export type Credited = { name: string; href: string; role: string };

export const LEVEL_CREDITS: Credited[] = [
  { name: "Jonathan Waller", href: "http://www.tanos.co.uk/jlpt/", role: "whose JLPT vocabulary, kanji and grammar lists most level estimates trace back to." },
  { name: "stephenmk", href: "https://github.com/stephenmk/yomitan-jlpt-vocab", role: "whose yomitan-jlpt-vocab maps those vocabulary lists onto JMdict entries." },
];
