import type { CurriculumLevel } from '../types';

/**
 * After a second failed attempt at a lesson that names a `detour`: a lesson to try instead,
 * so a stuck learner keeps moving and can come back later. It's the detour, or the first of
 * its prerequisites the learner hasn't done. Null when there's nothing to offer.
 */
export function pickDetour(
  level: CurriculumLevel,
  curriculum: readonly CurriculumLevel[],
  completed: readonly string[],
  attempts: number,
  passed: boolean,
): CurriculumLevel | null {
  if (passed || !level.detour || attempts < 2 || completed.includes(level.id)) return null;
  const detour = curriculum.find((l) => l.id === level.detour);
  if (!detour || completed.includes(detour.id)) return null;
  const missing = (detour.prerequisites ?? []).find((p) => !completed.includes(p));
  if (!missing) return detour;
  return curriculum.find((l) => l.id === missing) ?? null;
}
