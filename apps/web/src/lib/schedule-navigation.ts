import type { GameDateSummary } from "@/contracts/game";

const DAY_IN_MILLISECONDS = 86_400_000;

const pacificClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Keep the previous night's games through 6:59 a.m. Pacific, even across DST. */
export function scheduleDay(now: Date): string {
  const { year, month, day, hour } = Object.fromEntries(
    pacificClock.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  const date = `${year}-${month}-${day}`;
  return Number(hour) < 7 ? shiftScheduleDate(date, -1) : date;
}

export function latestResultsDate(dates: GameDateSummary[]) {
  return dates.filter(day => day.hasResults).map(day => day.date).sort().at(-1);
}

export function nearbyGameDates(dates: GameDateSummary[], selected: string) {
  const days = dates.filter(day => day.gameCount > 0).map(day => day.date).sort();
  return {
    previous: days.findLast(date => date < selected),
    next: days.find(date => date > selected),
  };
}

export function resolveScheduleDate(
  requestedDate: string,
  gameDates: GameDateSummary[],
): string | undefined {
  const chronological = gameDates.map((entry) => entry.date).sort();
  const firstDate = chronological[0];
  const lastDate = chronological.at(-1);

  if (!firstDate || !lastDate) return undefined;
  return clampScheduleDate(requestedDate, firstDate, lastDate);
}

export function scheduleWeek(date: string): string[] {
  const parsed = parseUtcDate(date);
  const mondayOffset = (parsed.getUTCDay() + 6) % 7;
  const monday = addUtcDays(parsed, -mondayOffset);

  return Array.from({ length: 7 }, (_, index) =>
    formatUtcDate(addUtcDays(monday, index)),
  );
}

export function scheduleMonth(date: string): Array<string | null> {
  const parsed = parseUtcDate(date);
  const year = parsed.getUTCFullYear();
  const month = parsed.getUTCMonth();
  const first = new Date(Date.UTC(year, month, 1));
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const cells: Array<string | null> = Array.from(
    { length: mondayOffset },
    () => null,
  );

  for (let day = 1; day <= lastDay; day += 1) {
    cells.push(formatUtcDate(new Date(Date.UTC(year, month, day))));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function shiftScheduleMonth(date: string, months: number): string {
  const parsed = parseUtcDate(date);
  return formatUtcDate(
    new Date(
      Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth() + months, 1),
    ),
  );
}

export function scheduleMonthKey(date: string): string {
  return date.slice(0, 7);
}

// A week uses the same formats for every visible date and accessible label.
const monthYear = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("en-CA", { weekday: "short", timeZone: "UTC" });
const monthDay = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });

export function formatScheduleMonth(date: string): string {
  return monthYear.format(parseUtcDate(date));
}

export function shiftScheduleDate(date: string, days: number): string {
  return formatUtcDate(addUtcDays(parseUtcDate(date), days));
}

export function clampScheduleDate(
  date: string,
  firstDate: string,
  lastDate: string,
): string {
  if (date < firstDate) return firstDate;
  if (date > lastDate) return lastDate;
  return date;
}

export function formatScheduleDay(date: string): string {
  return weekday.format(parseUtcDate(date));
}

export function formatScheduleMonthDay(date: string): string {
  return monthDay.format(parseUtcDate(date));
}

function parseUtcDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_IN_MILLISECONDS);
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
