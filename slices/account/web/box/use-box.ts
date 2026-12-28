import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Stage } from "./stage.ts";

export type Picture = "loading" | "still" | "live";

const lookOf = () => `${document.documentElement.dataset.palette} ${document.documentElement.dataset.mode}`;

const watchLook = (changed: () => void) => {
  const watcher = new MutationObserver(changed);
  watcher.observe(document.documentElement, { attributeFilter: ["data-palette", "data-mode"] });
  return () => watcher.disconnect();
};

const CONTEXT: WebGLContextAttributes = { alpha: true, antialias: true, depth: true };
const DRAWN_BY_THE_PROCESSOR = /swiftshader|llvmpipe|software|basic render/i;

const rendererOf = (context: WebGL2RenderingContext) => {
  const names = context.getExtension("WEBGL_debug_renderer_info");
  return String(context.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : context.RENDERER));
};

const canvasThatDraws = () => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", CONTEXT);
  return context && !DRAWN_BY_THE_PROCESSOR.test(rendererOf(context)) ? canvas : undefined;
};

export const useBox = (picked: number | undefined, onPick: (place: number | undefined) => void) => {
  const near = useRef(picked);
  near.current = picked;
  const host = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage>(undefined);
  const [picture, setPicture] = useState<Picture>("loading");
  const look = useSyncExternalStore(watchLook, lookOf);

  useEffect(() => {
    const canvas = canvasThatDraws();
    if (!canvas) return setPicture("still");
    const [behind, front] = [host.current!, form.current!];
    let here = true;
    const show = (opened: Stage) => {
      if (!here) return opened.close();
      stage.current = opened;
      opened.look(near.current);
      setPicture("live");
    };
    const giveUp = () => {
      if (here) setPicture("still");
    };
    canvas.addEventListener("webglcontextlost", () => {
      stage.current = undefined;
      giveUp();
    });
    void import("./stage.ts").then(({ openStage }) => openStage(canvas, behind, front, onPick)).then(show).catch(giveUp);
    return () => {
      here = false;
      stage.current?.close();
      stage.current = undefined;
    };
  }, [look]);

  useEffect(() => stage.current?.look(picked), [picked]);

  return {
    host,
    form,
    picture,
    stir: () => stage.current?.stir(),
    leave: (onward: () => void) => (stage.current ? stage.current.leave(onward) : onward()),
  };
};
