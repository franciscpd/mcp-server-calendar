import { isAllDay } from './date.js';

export function validateEmail(email: string): void {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`Invalid email address: '${email}'`);
  }
}

export function validateNotEmpty(value: string, field: string): void {
  if (!value.trim()) {
    throw new Error(`Field '${field}' cannot be empty`);
  }
}

export function validateTimeRange(start: string, end: string): void {
  if (new Date(start).getTime() >= new Date(end).getTime()) {
    throw new Error(`Event start must be before end: start='${start}' end='${end}'`);
  }
}

export function validateDateTypeMatch(start: string, end: string): void {
  if (isAllDay(start) !== isAllDay(end)) {
    throw new Error('Start and end must both be dates or both be date-times.');
  }
}
