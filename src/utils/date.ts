const ALL_DAY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIMED_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}:\d{2}|Z)$/;

export interface EventDateTime {
  date?: string;
  dateTime?: string;
}

export function isAllDay(value: string): boolean {
  return !value.includes('T');
}

export function validateDateInput(value: string): void {
  if (ALL_DAY_REGEX.test(value) || TIMED_REGEX.test(value)) {
    return;
  }
  throw new Error(
    `Invalid date format: '${value}'. Expected ISO 8601: '2026-03-20' (all-day) or '2026-03-20T14:00:00-03:00' (timed).`,
  );
}

export function buildEventDateTime(value: string): EventDateTime {
  if (isAllDay(value)) {
    return { date: value };
  }
  return { dateTime: value };
}

export function calculateAllDayEnd(startDate: string): string {
  const date = new Date(startDate + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().split('T')[0];
}
