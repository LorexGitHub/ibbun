import { Fragment, type ChangeEvent, type InputHTMLAttributes } from "react";
import { toKana } from "wanakana";

export type FuriganaSegment = { text: string; reading?: string };

export const Furigana = ({ segments, readings = true }: { segments: readonly FuriganaSegment[]; readings?: boolean }) => (
  <span className="jp" lang="ja">
    {segments.map((s, i) =>
      readings && s.reading ? (
        <ruby key={i}>
          {s.text}
          <rp>(</rp>
          <rt>{s.reading}</rt>
          <rp>)</rp>
        </ruby>
      ) : (
        <Fragment key={i}>{s.text}</Fragment>
      ),
    )}
  </span>
);

export type Ime = "hiragana" | "katakana";
const IME_MODE = { hiragana: "toHiragana", katakana: "toKatakana" } as const;

const toKanaBeforeCursor = (input: HTMLInputElement, ime: Ime) => {
  const cursor = input.selectionEnd as number;
  const head = input.value.slice(0, cursor);
  const kana = toKana(head, { IMEMode: IME_MODE[ime] });
  if (kana === head) return;
  input.value = kana + input.value.slice(cursor);
  input.setSelectionRange(kana.length, kana.length);
};

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export const Input = (props: InputProps) => <input {...props} className="input" />;

type KanaInputProps = { ime: Ime; onChange: (event: ChangeEvent<HTMLInputElement>) => void } & Omit<InputProps, "type" | "onChange">;

export const KanaInput = ({ ime, onChange, ...rest }: KanaInputProps) => {
  const change = (event: ChangeEvent<HTMLInputElement>) => {
    if (!(event.nativeEvent as InputEvent).isComposing) toKanaBeforeCursor(event.target, ime);
    onChange(event);
  };
  return <input type="text" lang="ja" autoComplete="off" {...rest} className="input" onChange={change} />;
};
