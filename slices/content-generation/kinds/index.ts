import { answerData } from "./answer-data/index.ts";
import { exampleSentence } from "./example-sentence/index.ts";
import { explanation } from "./explanation/index.ts";
import { grammarFields } from "./grammar-fields/index.ts";
import type { Kind } from "./kind.ts";
import { practiceText } from "./practice-text/index.ts";
import { mergeProposal } from "./proposals/index.ts";
import { readingPassage } from "./reading-passage/index.ts";

export const KINDS: readonly Kind[] = [exampleSentence, answerData, readingPassage, mergeProposal, explanation, grammarFields, practiceText];
