import { createElement, Fragment, useSyncExternalStore, type ReactNode } from "react";

export const LANGUAGES = [
  { key: "en", name: "English" },
  { key: "ja", name: "日本語" },
] as const;

export type Language = (typeof LANGUAGES)[number]["key"];

const KEY = "ibbun.language";
const DEFAULT: Language = "en";

export const parseLanguage = (raw: string): Language => {
  const known = LANGUAGES.find(({ key }) => key === raw);
  if (!known) throw new Error("Saved language is not a language");
  return known.key;
};

const read = (): Language => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw === null ? DEFAULT : parseLanguage(raw);
  } catch {
    return DEFAULT;
  }
};

let current: Language = typeof window === "undefined" ? DEFAULT : read();
const listeners = new Set<() => void>();

export const language = (): Language => current;

export const applyLanguage = () => {
  document.documentElement.lang = current;
};

export const setLanguage = (next: Language) => {
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
  }
  applyLanguage();
  listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useLanguage = (): Language => useSyncExternalStore(subscribe, language, () => DEFAULT);

type Holes<S extends string> = S extends `${string}{${infer Name}}${infer Rest}` ? Name | Holes<Rest> : never;
type Fill<S extends string, V> = [Holes<S>] extends [never] ? [] : [values: Record<Holes<S>, V>];

const HOLE = /\{(\w+)\}/;

const spoken = (ja: Readonly<Record<string, string>>, english: string): string => (current === "ja" ? (ja[english] ?? english) : english);

// why: reads the language at render time, so App must re-render the whole tree when it changes; App does so through useLanguage
export const words = <const Ja extends Readonly<Record<string, string>>>(ja: Ja) => {
  type Key = keyof Ja & string;
  const parts = (english: string, values: Readonly<Record<string, ReactNode>> = {}): ReactNode[] =>
    spoken(ja, english)
      .split(HOLE)
      .map((part, i) => (i % 2 ? values[part] : part));
  return {
    t: <K extends Key>(english: K, ...[values]: Fill<K, string | number>): string => parts(english, values).join(""),
    rich: <K extends Key>(english: K, ...[values]: Fill<K, ReactNode>): ReactNode => parts(english, values).map((part, i) => createElement(Fragment, { key: i }, part)),
    message: (sent: string): string => spoken(ja, sent),
  };
};
