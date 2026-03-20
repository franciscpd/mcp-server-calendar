import { describe, it, expect } from 'vitest';
import { formatEvent, formatEventDetail, formatCalendar, formatFreeBusy, buildPagination } from './format.js';
import type { calendar_v3 } from 'googleapis';

const mockEvent: calendar_v3.Schema$Event = {
  id: 'event123',
  summary: 'Team Standup',
  start: { dateTime: '2026-03-20T09:00:00-03:00' },
  end: { dateTime: '2026-03-20T09:30:00-03:00' },
  location: 'Room A',
  description: 'Daily standup meeting',
  attendees: [
    { email: 'a@test.com', responseStatus: 'accepted' },
    { email: 'b@test.com', responseStatus: 'needsAction' },
  ],
  status: 'confirmed',
  hangoutLink: 'https://meet.google.com/abc',
};

describe('formatEvent', () => {
  it('extracts compact fields', () => {
    const result = formatEvent(mockEvent);
    expect(result).toEqual({
      id: 'event123', summary: 'Team Standup',
      start: '2026-03-20T09:00:00-03:00', end: '2026-03-20T09:30:00-03:00',
      location: 'Room A', description: 'Daily standup meeting',
      attendeesCount: 2, status: 'confirmed', hangoutLink: 'https://meet.google.com/abc',
    });
  });
  it('truncates long descriptions to 200 chars', () => {
    const longEvent = { ...mockEvent, description: 'x'.repeat(250) };
    const result = formatEvent(longEvent);
    expect(result.description!.length).toBeLessThanOrEqual(203);
  });
  it('handles all-day events', () => {
    const allDay = { ...mockEvent, start: { date: '2026-03-20' }, end: { date: '2026-03-21' } };
    const result = formatEvent(allDay);
    expect(result.start).toBe('2026-03-20');
    expect(result.end).toBe('2026-03-21');
  });
  it('handles missing optional fields', () => {
    const minimal: calendar_v3.Schema$Event = {
      id: 'min1', summary: 'Minimal',
      start: { dateTime: '2026-03-20T10:00:00Z' }, end: { dateTime: '2026-03-20T11:00:00Z' },
    };
    const result = formatEvent(minimal);
    expect(result.location).toBeNull();
    expect(result.description).toBeNull();
    expect(result.attendeesCount).toBe(0);
    expect(result.hangoutLink).toBeNull();
  });
});

describe('formatEventDetail', () => {
  it('includes attendees with RSVP status', () => {
    const result = formatEventDetail(mockEvent);
    expect(result.attendees).toEqual([
      { email: 'a@test.com', responseStatus: 'accepted' },
      { email: 'b@test.com', responseStatus: 'needsAction' },
    ]);
  });
  it('includes full description (not truncated)', () => {
    const longEvent = { ...mockEvent, description: 'x'.repeat(500) };
    const result = formatEventDetail(longEvent);
    expect(result.description).toBe('x'.repeat(500));
  });
});

describe('formatCalendar', () => {
  it('extracts calendar fields', () => {
    const cal: calendar_v3.Schema$CalendarListEntry = {
      id: 'cal1', summary: 'Work', primary: true,
      timeZone: 'America/Sao_Paulo', backgroundColor: '#4285f4',
    };
    expect(formatCalendar(cal)).toEqual({
      id: 'cal1', summary: 'Work', primary: true,
      timeZone: 'America/Sao_Paulo', backgroundColor: '#4285f4',
      accessRole: null,
    });
  });

  it('includes accessRole', () => {
    const cal: calendar_v3.Schema$CalendarListEntry = {
      id: 'cal1', summary: 'Work', primary: true,
      timeZone: 'America/Sao_Paulo', backgroundColor: '#4285f4',
      accessRole: 'owner',
    };
    expect(formatCalendar(cal)).toEqual({
      id: 'cal1', summary: 'Work', primary: true,
      timeZone: 'America/Sao_Paulo', backgroundColor: '#4285f4',
      accessRole: 'owner',
    });
  });

  it('defaults accessRole to null when missing', () => {
    const cal: calendar_v3.Schema$CalendarListEntry = {
      id: 'cal2', summary: 'Shared',
    };
    expect(formatCalendar(cal).accessRole).toBeNull();
  });
});

describe('buildPagination', () => {
  it('returns token and has_more when nextPageToken exists', () => {
    expect(buildPagination('abc123')).toEqual({
      next_page_token: 'abc123',
      has_more: true,
    });
  });

  it('returns null token and false has_more when no token', () => {
    expect(buildPagination(null)).toEqual({
      next_page_token: null,
      has_more: false,
    });
  });

  it('handles undefined', () => {
    expect(buildPagination(undefined)).toEqual({
      next_page_token: null,
      has_more: false,
    });
  });

  it('handles no argument', () => {
    expect(buildPagination()).toEqual({
      next_page_token: null,
      has_more: false,
    });
  });
});

describe('formatFreeBusy', () => {
  it('extracts busy blocks per calendar', () => {
    const data: calendar_v3.Schema$FreeBusyResponse = {
      calendars: {
        'cal1': { busy: [{ start: '2026-03-20T09:00:00Z', end: '2026-03-20T10:00:00Z' }] },
        'cal2': { busy: [] },
      },
    };
    const result = formatFreeBusy(data);
    expect(result.calendars['cal1'].busy).toEqual([{ start: '2026-03-20T09:00:00Z', end: '2026-03-20T10:00:00Z' }]);
    expect(result.calendars['cal2'].busy).toEqual([]);
  });
  it('includes calendars with no busy blocks (empty array)', () => {
    const data: calendar_v3.Schema$FreeBusyResponse = {
      calendars: { 'free-cal': { busy: [] } },
    };
    expect(formatFreeBusy(data).calendars['free-cal'].busy).toEqual([]);
  });
});
