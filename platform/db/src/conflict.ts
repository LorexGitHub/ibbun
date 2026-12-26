// why: a trial loads this file in the browser, so nothing here may come from Node
const SERIALIZATION_FAILURE = "40001";
const BASE_DELAY_MS = 10;
export const CONFLICT_ATTEMPTS = 6;

const isConflict = (error: unknown): boolean =>
  error instanceof Error && (("code" in error && error.code === SERIALIZATION_FAILURE) || isConflict(error.cause));

export const retryConflicts = async <T>(work: () => Promise<T>, attempts = CONFLICT_ATTEMPTS): Promise<T> => {
  try {
    return await work();
  } catch (error) {
    if (attempts <= 1 || !isConflict(error)) throw error;
    const delay = Math.random() * BASE_DELAY_MS * 2 ** (CONFLICT_ATTEMPTS - attempts);
    await new Promise((resolve) => setTimeout(resolve, delay));
    return retryConflicts(work, attempts - 1);
  }
};
