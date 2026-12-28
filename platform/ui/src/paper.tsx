import { useRef, type ButtonHTMLAttributes } from "react";
import { KeyMark, useKey } from "./keys.tsx";

export type ButtonVariant = "secondary" | "primary" | "loud";
export type ButtonLook = { variant?: ButtonVariant; big?: boolean };

export const buttonClass = ({ variant = "secondary", big = false }: ButtonLook = {}): string =>
  ["btn", variant !== "secondary" && `btn--${variant}`, big && "btn--big"].filter(Boolean).join(" ");

type ButtonProps = ButtonLook &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    hotkey?: string;
  };

export const Button = ({ variant, big, hotkey, children, ...rest }: ButtonProps) => {
  const button = useRef<HTMLButtonElement>(null);
  useKey(hotkey, () => button.current!.click());
  return (
    <button type="button" aria-keyshortcuts={hotkey} {...rest} ref={button} className={buttonClass({ variant, big })}>
      {children}
      {hotkey && <KeyMark of={hotkey} />}
    </button>
  );
};

export const pillClass = (ink: boolean): string => (ink ? "pill pill--ink" : "pill");
