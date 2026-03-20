import { describe, it, expect } from 'vitest';
import { validateEmail, validateNotEmpty, validateTimeRange, validateDateTypeMatch } from './validation.js';

describe('validateEmail', () => {
  it('accepts valid email addresses', () => {
    expect(() => validateEmail('user@example.com')).not.toThrow();
    expect(() => validateEmail('name+tag@domain.co.uk')).not.toThrow();
  });

  it('rejects emails without @', () => {
    expect(() => validateEmail('invalid')).toThrow("Invalid email address: 'invalid'");
  });

  it('rejects emails without domain dot', () => {
    expect(() => validateEmail('user@domain')).toThrow("Invalid email address: 'user@domain'");
  });

  it('rejects empty string', () => {
    expect(() => validateEmail('')).toThrow("Invalid email address: ''");
  });
});

describe('validateNotEmpty', () => {
  it('accepts non-empty strings', () => {
    expect(() => validateNotEmpty('hello', 'summary')).not.toThrow();
  });

  it('rejects empty string', () => {
    expect(() => validateNotEmpty('', 'summary')).toThrow("Field 'summary' cannot be empty");
  });

  it('rejects whitespace-only string', () => {
    expect(() => validateNotEmpty('   ', 'summary')).toThrow("Field 'summary' cannot be empty");
  });
});

describe('validateTimeRange', () => {
  it('accepts start before end', () => {
    expect(() => validateTimeRange(
      '2026-03-25T14:00:00-03:00',
      '2026-03-25T15:00:00-03:00',
    )).not.toThrow();
  });

  it('rejects start equal to end', () => {
    expect(() => validateTimeRange(
      '2026-03-25T14:00:00Z',
      '2026-03-25T14:00:00Z',
    )).toThrow('start must be before end');
  });

  it('rejects start after end', () => {
    expect(() => validateTimeRange(
      '2026-03-25T16:00:00Z',
      '2026-03-25T14:00:00Z',
    )).toThrow('start must be before end');
  });

  it('handles different timezone offsets correctly', () => {
    // 14:00 UTC-3 = 17:00 UTC, which is after 15:00 UTC
    expect(() => validateTimeRange(
      '2026-03-25T14:00:00-03:00',
      '2026-03-25T15:00:00Z',
    )).toThrow('start must be before end');
  });
});

describe('validateDateTypeMatch', () => {
  it('accepts both all-day', () => {
    expect(() => validateDateTypeMatch('2026-03-25', '2026-03-26')).not.toThrow();
  });

  it('accepts both timed', () => {
    expect(() => validateDateTypeMatch(
      '2026-03-25T14:00:00Z',
      '2026-03-25T15:00:00Z',
    )).not.toThrow();
  });

  it('rejects all-day start with timed end', () => {
    expect(() => validateDateTypeMatch(
      '2026-03-25',
      '2026-03-25T15:00:00Z',
    )).toThrow('Start and end must both be dates or both be date-times');
  });

  it('rejects timed start with all-day end', () => {
    expect(() => validateDateTypeMatch(
      '2026-03-25T14:00:00Z',
      '2026-03-26',
    )).toThrow('Start and end must both be dates or both be date-times');
  });
});
