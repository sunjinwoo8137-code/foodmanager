// Meal schedule + voting window logic. Single source of truth.
export type MealType = "breakfast" | "lunch" | "snacks";

export const MEALS: Record<MealType, { label: string; startH: number; startM: number; endH: number; endM: number; emoji: string }> = {
  breakfast: { label: "Breakfast", startH: 7, startM: 0, endH: 9, endM: 0, emoji: "🌅" },
  lunch:     { label: "Lunch",     startH: 11, startM: 0, endH: 14, endM: 0, emoji: "🍱" },
  snacks:    { label: "Evening Snacks", startH: 16, startM: 30, endH: 17, endM: 30, emoji: "☕" },
};

export const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "snacks"];

export function formatTimeRange(m: MealType): string {
  const meal = MEALS[m];
  const fmt = (h: number, mi: number) => {
    const ap = h >= 12 ? "PM" : "AM";
    const hh = h % 12 === 0 ? 12 : h % 12;
    return `${hh}:${mi.toString().padStart(2, "0")} ${ap}`;
  };
  return `${fmt(meal.startH, meal.startM)} – ${fmt(meal.endH, meal.endM)}`;
}

export function todayISO(d = new Date()): string {
  const y = d.getFullYear();
  const m = (d.getMonth() + 1).toString().padStart(2, "0");
  const day = d.getDate().toString().padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Voting opens 24h before meal start, closes 4h before meal start.
export function votingWindow(mealDateISO: string, meal: MealType): { opensAt: Date; closesAt: Date; mealStart: Date } {
  const [y, mo, d] = mealDateISO.split("-").map(Number);
  const mealStart = new Date(y, mo - 1, d, MEALS[meal].startH, MEALS[meal].startM, 0, 0);
  const opensAt = new Date(mealStart.getTime() - 24 * 60 * 60 * 1000);
  const closesAt = new Date(mealStart.getTime() - 4 * 60 * 60 * 1000);
  return { opensAt, closesAt, mealStart };
}

export type VotingState = "scheduled-open" | "scheduled-closed-not-yet" | "scheduled-closed-passed" | "admin-open" | "admin-closed";

export function computeVotingState(
  mealDateISO: string,
  meal: MealType,
  override: "open" | "closed" | null,
  now = new Date()
): { isOpen: boolean; state: VotingState; opensAt: Date; closesAt: Date; mealStart: Date } {
  const { opensAt, closesAt, mealStart } = votingWindow(mealDateISO, meal);
  if (override === "open") return { isOpen: true, state: "admin-open", opensAt, closesAt, mealStart };
  if (override === "closed") return { isOpen: false, state: "admin-closed", opensAt, closesAt, mealStart };
  if (now < opensAt) return { isOpen: false, state: "scheduled-closed-not-yet", opensAt, closesAt, mealStart };
  if (now >= closesAt) return { isOpen: false, state: "scheduled-closed-passed", opensAt, closesAt, mealStart };
  return { isOpen: true, state: "scheduled-open", opensAt, closesAt, mealStart };
}
