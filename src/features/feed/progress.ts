export const DAILY_GOAL = 5;
export const XP_PER_BOOKMARK = 20;

type ReadingAction = "later" | "done";

export type Progress = {
  decisions: { id: string; action: ReadingAction; day: string; previousStatus?: "inbox" | "learning" }[];
  sessionStart: number;
  review: Record<string, string>;
};

export const emptyProgress: Progress = { decisions: [], sessionStart: 0, review: {} };

export function dayKey(date: Date, offset = 0) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join("-");
}

export function getReadingStats(decisions: Progress["decisions"], now: Date) {
  const completed = decisions.filter(({ action }) => action === "done");
  const activeDays = new Set(completed.map(({ day }) => day));
  const today = dayKey(now);
  let offset = activeDays.has(today) ? 0 : -1;
  let streak = 0;

  while (activeDays.has(dayKey(now, offset))) {
    streak++;
    offset--;
  }

  return {
    today: completed.filter(({ day }) => day === today).length,
    xp: new Set(completed.map(({ id }) => id)).size * XP_PER_BOOKMARK,
    streak,
  };
}

