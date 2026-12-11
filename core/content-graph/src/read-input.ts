import { BrowsableType, IdList, Level, parseInput, SearchOptions, SearchQuery, Uuid } from "./input.ts";
import type { ContentGraph } from "./read.ts";

export const guarded = (graph: ContentGraph): ContentGraph => {
  const id = (value: unknown) => parseInput(Uuid, value, "id");
  return {
    studyItem: async (itemId) => graph.studyItem(id(itemId) as never),
    readingPassage: async (passageId) => graph.readingPassage(id(passageId)),
    word: async (wordId) => graph.word(id(wordId) as never),
    successorOf: async (wordId) => graph.successorOf(id(wordId) as never),
    levelList: async (level, type) => graph.levelList(parseInput(Level, level, "level"), parseInput(BrowsableType, type, "type")),
    listeningClips: async (level) => graph.listeningClips(parseInput(Level, level, "level")),
    atLevel: async (ids, level) => graph.atLevel(parseInput(IdList, ids, "ids") as never, parseInput(Level, level, "level")),
    search: async (query, options = {}) => graph.search(parseInput(SearchQuery, query, "query"), parseInput(SearchOptions, options, "search options")),
    credits: async () => graph.credits(),
    pathItems: async () => graph.pathItems(),
  };
};
