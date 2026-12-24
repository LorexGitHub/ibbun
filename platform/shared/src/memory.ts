export type Memory = { hold<T>(name: string, make: () => T): T };

export const createMemory = (): Memory => {
  const held = new Map<string, unknown>();
  return {
    hold<T>(name: string, make: () => T): T {
      if (!held.has(name)) held.set(name, make());
      return held.get(name) as T;
    },
  };
};
