import { Furigana } from "@ibbun/ui";
import type { Run } from "../contract.ts";

export const RunText = ({ run, furigana }: { run: Run; furigana: boolean }) => (
  <Furigana segments={[{ text: run.text, ...(run.reading && { reading: run.reading }) }]} readings={furigana || run.story !== null} />
);
