import type { Season } from "./types";
import { isVideoUrl } from "./embed";
import { buenosAiresDay } from "./season-intro";

/**
 * Prefer the current video, otherwise the most recent earlier Season with one.
 * A Season that hasn't started yet (its Opening, or fechaInicio, is after
 * today) never uses its own video: it can't have an aftermovie of itself.
 */
export function getAftermovieSeason(current: Season | null, seasons: Season[],
  { startsOn, today = buenosAiresDay() }: { startsOn?: string; today?: string } = {}): Season | null {
  if (!current) return null;
  const started = (startsOn ?? current.fechaInicio) <= today;
  if (started && current.aftermovieUrl && isVideoUrl(current.aftermovieUrl)) return current;
  return [...seasons]
    .filter(s => s.fechaInicio < current.fechaInicio && s.aftermovieUrl && isVideoUrl(s.aftermovieUrl))
    .sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio))[0] ?? null;
}

export function seasonDisplayName(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
}
