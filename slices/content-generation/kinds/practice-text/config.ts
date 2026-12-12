export const LENGTH_SHARE = { short: 0, medium: 0.5, exam: 1 } as const;
export type Length = keyof typeof LENGTH_SHARE;
