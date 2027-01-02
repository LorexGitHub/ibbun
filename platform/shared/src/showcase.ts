import { z } from "zod";

// why: pass process.env.SHOWCASE on the server, import.meta.env.VITE_SHOWCASE in the browser
export const isShowcase = (value: string | undefined): boolean => value === "1";

export const Stories = z.enum(["on", "account", "off"]);
export type Stories = z.infer<typeof Stories>;

// why: pass process.env.SHOWCASE_STORIES as `switched`; a guest never gets a story, because each one costs AI money
export const storiesFor = (showcase: string | undefined, switched: string | undefined, guest: boolean): Stories => {
  if (!isShowcase(showcase)) return "on";
  if (switched !== "1") return "off";
  return guest ? "account" : "on";
};

// why: the samples are fixed content that costs nothing, so the stories switch does not hide them
export const samplesFor = (showcase: string | undefined, guest: boolean): boolean => isShowcase(showcase) && guest;

export const SHOWCASE_NO_STORIES: Readonly<Record<Exclude<Stories, "on">, string>> = {
  account: "Stories written from your cards need an account.",
  off: "Stories written from your cards aren't available in this showcase.",
};

export const SHOWCASE_NO_PRACTICE = "Practice Texts aren't available in this showcase.";

export const SHOWCASE_OFF_SLICES: readonly string[] = ["content-generation", "content-approval", "import"];
