import type { ReactNode } from "react";
import type { ConfidenceLevel } from "../contract.ts";

const CONFIDENCE: Record<ConfidenceLevel, { label: string; shape: ReactNode }> = {
  high: { label: "確認済み", shape: <circle cx="6" cy="6" r="5" fill="currentColor" /> },
  medium: {
    label: "修正済み",
    shape: (
      <>
        <circle cx="6" cy="6" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M6 1.75a4.25 4.25 0 0 0 0 8.5z" fill="currentColor" />
      </>
    ),
  },
  low: { label: "要注意", shape: <circle cx="6" cy="6" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.5" /> },
};

export const ConfidenceMark = ({ confidence }: { confidence: ConfidenceLevel }) => {
  const { label, shape } = CONFIDENCE[confidence];
  return (
    <span className="confidence" data-confidence={confidence}>
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
        {shape}
      </svg>
      <span lang="ja">{label}</span>
    </span>
  );
};
