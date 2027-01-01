import type { BatchText } from "@ibbun/progress";
import { compareLevels } from "@ibbun/shared";
import type { BatchLevel } from "../../passage/plan-numbers.ts";
import type { Place, PlotShape } from "./parts/index.ts";

type Story = NonNullable<BatchText["story"]>;

const NEEDS_EXPLAINING = ["small-mystery", "secret-revealed"];

const written = (items: readonly { text: string }[]) => items.map((item) => item.text).join(", ");

const extraLines = ({ mood, object, ending }: Story) => [
  ...(mood ? [`Mood: ${mood}.`] : []),
  ...(object ? [`An important thing in it: ${object}.`] : []),
  ...(ending ? [`Ending: ${ending}.`] : []),
];

const characterRule = (level: BatchLevel) => {
  if (level === "N5") return "Two named characters. It all happens in one day, told in time order.";
  if (level === "N4") return "One to three named characters. Tell it in time order.";
  return "One to three named characters. It may cover any span of time.";
};

const limits = (level: BatchLevel) => {
  const alcohol = level !== "unlevelled" && compareLevels(level, "N4") <= 0 ? "no alcohol" : "alcohol only in passing";
  return `No violence, death, politics or anything sexual, and ${alcohol}.`;
};

export type StoryLinesInput = { story: Story; place: Place; shape: PlotShape; level: BatchLevel; worldDrives: boolean };

export const storyLines = ({ story, place, shape, level, worldDrives }: StoryLinesInput): string[] => [
  `World: ${story.worldDescription}.`,
  ...(worldDrives ? ["The main event must happen because of this World, and could not happen without it. You decide how."] : []),
  `Place: ${place.description}.`,
  `Plot: ${shape.instruction}`,
  ...(NEEDS_EXPLAINING.includes(shape.id) ? ["Give the reason in one clear explanation."] : []),
  ...extraLines(story),
  characterRule(level),
  "Build the story on one idea of your own. Something must change because of it, and the ending must pay it off.",
  "Every Grammar Point must serve the story: no sentence or question that is there only to use one.",
  ...(story.themeWords.length ? [`You may use these words, spelled exactly like this, even if they are above the level: ${written(story.themeWords)}.`] : []),
  story.names.length
    ? `Use these names, spelled exactly like this: ${written(story.names)}.`
    : "Give the characters common names, such as ジョン, 田中, 山田 or 佐藤.",
  "Make it your own: no existing characters, series or titles.",
  limits(level),
];

export const keepLines = (story: Story): string[] => [
  `Keep the same World (${story.worldDescription}) and the same Place.`,
  story.names.length ? `Keep these names, spelled exactly like this: ${written(story.names)}.` : "Keep the same names.",
  ...(story.themeWords.length ? [`Keep these words where the text has them, spelled exactly like this: ${written(story.themeWords)}.`] : []),
];
