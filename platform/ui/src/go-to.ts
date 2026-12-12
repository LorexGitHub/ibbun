const EVENT = "ibbun:go-to";

export const openGoTo = () => window.dispatchEvent(new Event(EVENT));

export const onGoTo = (open: () => void) => {
  window.addEventListener(EVENT, open);
  return () => window.removeEventListener(EVENT, open);
};
