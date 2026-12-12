// why: pass process.env.SHOWCASE on the server, import.meta.env.VITE_SHOWCASE in the browser
export const isShowcase = (value: string | undefined): boolean => value === "1";

export const SHOWCASE_NO_TEXTS = "Batch Texts and Practice Texts aren't available in this showcase.";

export const SHOWCASE_OFF_SLICES: readonly string[] = ["content-generation", "content-approval", "import", "credits"];
