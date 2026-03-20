import { describe, it, expect } from 'vitest';
import { isAllDay, validateDateInput, buildEventDateTime, calculateAllDayEnd } from './date.js';

describe('isAllDay', () => {
  it('returns true for date-only strings', () => {
    expect(isAllDay('2026-03-20')).toBe(true);
  });
  it('returns false for datetime strings', () => {
    expect(isAllDay('2026-03-20T14:00:00-03:00')).toBe(false);
    expect(isAllDay('2026-03-20T14:00:00Z')).toBe(false);
  });
});

describe('validateDateInput', () => {
  it('accepts YYYY-MM-DD', () => {
    expect(() => validateDateInput('2026-03-20')).not.toThrow();
  });
  it('accepts ISO 8601 with timezone offset', () => {
    expect(() => validateDateInput('2026-03-20T14:00:00-03:00')).not.toThrow();
    expect(() => validateDateInput('2026-03-20T14:00:00+05:30')).not.toThrow();
  });
  it('accepts ISO 8601 with Z', () => {
    expect(() => validateDateInput('2026-03-20T14:00:00Z')).not.toThrow();
  });
  it('rejects datetime without timezone', () => {
    expect(() => validateDateInput('2026-03-20T14:00:00')).toThrow('Invalid date format');
  });
  it('rejects natural language', () => {
    expect(() => validateDateInput('next tuesday')).toThrow('Invalid date format');
    expect(() => validateDateInput('tomorrow')).toThrow('Invalid date format');
  });
  it('rejects locale formats', () => {
    expect(() => validateDateInput('20/03/2026')).toThrow('Invalid date format');
    expect(() => validateDateInput('March 20, 2026')).toThrow('Invalid date format');
  });
  it('includes the invalid value and expected format in the error', () => {
    expect(() => validateDateInput('bad')).toThrow("Invalid date format: 'bad'");
    expect(() => validateDateInput('bad')).toThrow('Expected ISO 8601');
  });
});

describe('buildEventDateTime', () => {
  it('builds all-day EventDateTime', () => {
    expect(buildEventDateTime('2026-03-20')).toEqual({ date: '2026-03-20' });
  });
  it('builds timed EventDateTime with offset', () => {
    expect(buildEventDateTime('2026-03-20T14:00:00-03:00')).toEqual({
      dateTime: '2026-03-20T14:00:00-03:00',
    });
  });
  it('builds timed EventDateTime with Z', () => {
    expect(buildEventDateTime('2026-03-20T14:00:00Z')).toEqual({
      dateTime: '2026-03-20T14:00:00Z',
    });
  });
});

describe('calculateAllDayEnd', () => {
  it('adds one day for exclusive end', () => {
    expect(calculateAllDayEnd('2026-03-20')).toBe('2026-03-21');
  });
  it('handles month boundary', () => {
    expect(calculateAllDayEnd('2026-03-31')).toBe('2026-04-01');
  });
  it('handles year boundary', () => {
    expect(calculateAllDayEnd('2026-12-31')).toBe('2027-01-01');
  });
  it('handles leap year', () => {
    expect(calculateAllDayEnd('2028-02-28')).toBe('2028-02-29');
    expect(calculateAllDayEnd('2028-02-29')).toBe('2028-03-01');
  });
});
