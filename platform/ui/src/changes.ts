export const createChanges = () => {
  const listeners = new Set<() => void>();
  return {
    announce: () => listeners.forEach((l) => l()),
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
};
