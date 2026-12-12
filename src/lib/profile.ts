import type { ExperienceEntry } from "../data/profile";

/** Returns experience entries newest first (by `start` descending), without mutating the input. */
export function sortExperience(entries: ExperienceEntry[]): ExperienceEntry[] {
  return [...entries].sort((a, b) => b.start.localeCompare(a.start));
}
