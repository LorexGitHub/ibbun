import { useLayoutEffect, useRef } from "react";

export const SMALLEST_PX = 15;

type Box = Pick<HTMLElement, "scrollWidth" | "clientWidth" | "scrollHeight" | "clientHeight"> & { style: { fontSize: string } };

const overflows = (box: Box) => box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1;

export const fit = (box: Box, largest: number) => {
  let size = largest;
  box.style.fontSize = `${size}px`;
  while (size > SMALLEST_PX && overflows(box)) {
    size = Math.max(SMALLEST_PX, size - 1);
    box.style.fontSize = `${size}px`;
  }
};

export const useFit = <E extends HTMLElement>() => {
  const ref = useRef<E>(null);
  useLayoutEffect(() => {
    const box = ref.current!;
    const refit = () => {
      box.style.fontSize = "";
      fit(box, parseFloat(getComputedStyle(box).fontSize) || SMALLEST_PX);
    };
    refit();
    const resized = new ResizeObserver(refit);
    resized.observe(box.parentElement!);
    // why: fonts.ready can resolve before a slow stylesheet has added its fonts; loadingdone fires for each late one.
    document.fonts?.addEventListener("loadingdone", refit);
    return () => {
      resized.disconnect();
      document.fonts?.removeEventListener("loadingdone", refit);
    };
  });
  return ref;
};
