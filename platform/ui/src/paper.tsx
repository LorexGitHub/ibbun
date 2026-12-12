import { useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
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

export const Pill = ({ ink = false, children }: { ink?: boolean; children: ReactNode }) => (
  <span className={pillClass(ink)}>{children}</span>
);

export const Card = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={className ? `card ${className}` : "card"}>{children}</div>
);

export type Tear = "nav" | "band" | "sheet";
export type Fill = "paper" | "kraft" | "pear";

export const Sheet = ({ tear, fill, children }: { tear: Tear; fill: Fill; children: ReactNode }) => (
  <div className="sheet-wrap" data-tear={tear}>
    <div className="fringe" aria-hidden="true" />
    <div className="torn" data-fill={fill}>
      {children}
    </div>
  </div>
);
