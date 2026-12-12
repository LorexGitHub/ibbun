export const once = <T>(build: () => T): (() => T) => {
  let value: T | undefined;
  return () => (value ??= build());
};

export const required = (env: Record<string, string | undefined>, name: string): string => {
  const value = env[name];
  if (value === undefined || value.trim() === "") throw new Error(`${name} is not set`);
  return value;
};
