import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerCreateEvent } from './create-event.js';
import { createMockServer } from './test-helpers.js';

const mockEventsInsert = vi.fn();
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: { insert: mockEventsInsert } })) },
}));

describe('registerCreateEvent', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool', () => {
    registerCreateEvent(server as any, calendar as any);
    expect(server.has('calendar_create_event')).toBe(true);
  });

  it('creates a timed event with all fields', async () => {
    mockEventsInsert.mockResolvedValueOnce({
      data: {
        id: 'new-evt', summary: 'Team Meeting',
        start: { dateTime: '2026-03-25T14:00:00-03:00' },
        end: { dateTime: '2026-03-25T15:00:00-03:00' },
        location: 'Room A', description: 'Discuss Q2 goals',
        attendees: [{ email: 'alice@co.com', responseStatus: 'needsAction' }],
        status: 'confirmed', hangoutLink: 'https://meet.google.com/abc',
        reminders: { useDefault: true },
      },
    });

    registerCreateEvent(server as any, calendar as any);
    const result = await server.call('calendar_create_event', {
      summary: 'Team Meeting',
      start: '2026-03-25T14:00:00-03:00',
      end: '2026-03-25T15:00:00-03:00',
      description: 'Discuss Q2 goals',
      location: 'Room A',
      attendees: ['alice@co.com'],
      send_notifications: true,
    }) as any;

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.id).toBe('new-evt');
    expect(parsed.attendees).toEqual([{ email: 'alice@co.com', responseStatus: 'needsAction' }]);

    expect(mockEventsInsert).toHaveBeenCalledWith({
      calendarId: 'primary',
      sendUpdates: 'all',
      requestBody: expect.objectContaining({
        summary: 'Team Meeting',
        start: { dateTime: '2026-03-25T14:00:00-03:00' },
        end: { dateTime: '2026-03-25T15:00:00-03:00' },
        description: 'Discuss Q2 goals',
        location: 'Room A',
        attendees: [{ email: 'alice@co.com' }],
      }),
    });
  });

  it('creates all-day event without end (auto-calculates end)', async () => {
    mockEventsInsert.mockResolvedValueOnce({
      data: { id: 'allday-evt', summary: 'Day Off', start: { date: '2026-03-25' }, end: { date: '2026-03-26' }, status: 'confirmed' },
    });

    registerCreateEvent(server as any, calendar as any);
    await server.call('calendar_create_event', { summary: 'Day Off', start: '2026-03-25' });

    expect(mockEventsInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        requestBody: expect.objectContaining({
          start: { date: '2026-03-25' },
          end: { date: '2026-03-26' },
        }),
      }),
    );
  });

  it('maps attendees from string[] to [{email}]', async () => {
    mockEventsInsert.mockResolvedValueOnce({ data: { id: 'e1', summary: 'Test', start: { dateTime: '2026-03-25T10:00:00Z' }, end: { dateTime: '2026-03-25T11:00:00Z' } } });

    registerCreateEvent(server as any, calendar as any);
    await server.call('calendar_create_event', {
      summary: 'Test', start: '2026-03-25T10:00:00Z', end: '2026-03-25T11:00:00Z',
      attendees: ['a@b.com', 'c@d.com'],
    });

    const body = mockEventsInsert.mock.calls[0][0].requestBody;
    expect(body.attendees).toEqual([{ email: 'a@b.com' }, { email: 'c@d.com' }]);
  });

  it('rejects invalid email before API call', async () => {
    registerCreateEvent(server as any, calendar as any);
    const result = await server.call('calendar_create_event', {
      summary: 'Test', start: '2026-03-25T10:00:00Z', end: '2026-03-25T11:00:00Z',
      attendees: ['not-an-email'],
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Invalid email');
    expect(mockEventsInsert).not.toHaveBeenCalled();
  });

  it('rejects empty summary', async () => {
    registerCreateEvent(server as any, calendar as any);
    const result = await server.call('calendar_create_event', {
      summary: '  ', start: '2026-03-25T10:00:00Z', end: '2026-03-25T11:00:00Z',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('cannot be empty');
    expect(mockEventsInsert).not.toHaveBeenCalled();
  });

  it('rejects timed event without end', async () => {
    registerCreateEvent(server as any, calendar as any);
    const result = await server.call('calendar_create_event', {
      summary: 'Test', start: '2026-03-25T10:00:00Z',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('End time is required for timed events');
    expect(mockEventsInsert).not.toHaveBeenCalled();
  });

  it('rejects mixed date types (all-day start + timed end)', async () => {
    registerCreateEvent(server as any, calendar as any);
    const result = await server.call('calendar_create_event', {
      summary: 'Test', start: '2026-03-25', end: '2026-03-25T17:00:00Z',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('both be dates or both be date-times');
    expect(mockEventsInsert).not.toHaveBeenCalled();
  });

  it('uses sendUpdates none when send_notifications is false', async () => {
    mockEventsInsert.mockResolvedValueOnce({ data: { id: 'e1', summary: 'Silent', start: { dateTime: '2026-03-25T10:00:00Z' }, end: { dateTime: '2026-03-25T11:00:00Z' } } });

    registerCreateEvent(server as any, calendar as any);
    await server.call('calendar_create_event', {
      summary: 'Silent', start: '2026-03-25T10:00:00Z', end: '2026-03-25T11:00:00Z',
      send_notifications: false,
    });

    expect(mockEventsInsert).toHaveBeenCalledWith(expect.objectContaining({ sendUpdates: 'none' }));
  });

  it('includes timezone in start/end when provided', async () => {
    mockEventsInsert.mockResolvedValueOnce({ data: { id: 'e1', summary: 'TZ Test', start: { dateTime: '2026-03-25T10:00:00Z' }, end: { dateTime: '2026-03-25T11:00:00Z' } } });

    registerCreateEvent(server as any, calendar as any);
    await server.call('calendar_create_event', {
      summary: 'TZ Test', start: '2026-03-25T10:00:00Z', end: '2026-03-25T11:00:00Z',
      timezone: 'America/Sao_Paulo',
    });

    const body = mockEventsInsert.mock.calls[0][0].requestBody;
    expect(body.start.timeZone).toBe('America/Sao_Paulo');
    expect(body.end.timeZone).toBe('America/Sao_Paulo');
  });
});
