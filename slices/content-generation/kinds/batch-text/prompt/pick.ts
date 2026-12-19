import type { LearnerId, StudyItemId } from "@ibbun/shared";
import { pickOne, seededRng, shuffled, type Rng } from "./rng.ts";
import type { SituationTag } from "./points.ts";
import { GENRES, SETTINGS, type Genre, type Setting } from "./scenes.ts";

export const SETTING_MEMORY = 3;

type Needs = { id: StudyItemId; situationTags: readonly SituationTag[] };

const covers = (setting: Setting, point: Needs) => point.situationTags.every((tag) => setting.tags.includes(tag));

export type SettingPick = { setting: Setting; uncovered: StudyItemId[] };

export const pickSetting = (points: readonly Needs[], rng: Rng, recent: readonly string[] = [], settings: readonly Setting[] = SETTINGS): SettingPick => {
  const scored = settings.map((setting) => ({ setting, uncovered: points.filter((p) => !covers(setting, p)).map((p) => p.id) }));
  const fewest = Math.min(...scored.map((s) => s.uncovered.length));
  const best = scored.filter((s) => s.uncovered.length === fewest);
  const avoid = recent.slice(-SETTING_MEMORY);
  const fresh = best.filter((s) => !avoid.includes(s.setting.id));
  return pickOne(fresh.length ? fresh : best, rng);
};

export const pickGenre = (learnerId: LearnerId, textIndex: number, genres: readonly Genre[] = GENRES): Genre => {
  const order = shuffled(genres, seededRng(learnerId));
  return order[((textIndex % order.length) + order.length) % order.length]!;
};
