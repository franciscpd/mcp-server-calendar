import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerGetEvent } from './get-event.js';

const mockEventsGet = vi.fn();
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: { get: mockEventsGet } })) },
}));

type ToolHandler = (params: Record<string, unknown>) => Promise<unknown>;

function createMockServer() {
  const handlers = new Map<string, ToolHandler>();
  return {
    tool(name: string, _description: string, _schema: unknown, handler: ToolHandler) {
      handlers.set(name, handler);
    },
    call(name: string, params: Record<string, unknown> = {}) {
      const handler = handlers.get(name);
      if (!handler) throw new Error(`Tool "${name}" not registered`);
      return handler(params);
    },
    has(name: string) {
      return handlers.has(name);
    },
  };
}

describe('registerGetEvent', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool with the correct name', () => {
    registerGetEvent(server as any, calendar as any);
    expect(server.has('calendar_get_event')).toBe(true);
  });

  it('returns full event detail including attendees with RSVP, recurrence, and reminders', async () => {
    mockEventsGet.mockResolvedValueOnce({
      data: {
        id: 'evt-abc',
        summary: 'Weekly Planning',
        start: { dateTime: '2026-03-20T10:00:00Z' },
        end: { dateTime: '2026-03-20T11:00:00Z' },
        location: 'Conference Room A',
        description: 'Full description text here, no truncation applied even if very long.',
        attendees: [
          { email: 'alice@example.com', responseStatus: 'accepted' },
          { email: 'bob@example.com', responseStatus: 'declined' },
          { email: 'carol@example.com', responseStatus: 'needsAction' },
        ],
        recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=FR'],
        reminders: {
          useDefault: false,
          overrides: [{ method: 'email', minutes: 30 }, { method: 'popup', minutes: 10 }],
        },
        status: 'confirmed',
        hangoutLink: 'https://meet.google.com/xyz',
      },
    });

    registerGetEvent(server as any, calendar as any);
    const result = await server.call('calendar_get_event', {
      calendar_id: 'primary',
      event_id: 'evt-abc',
    }) as any;

    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.id).toBe('evt-abc');
    expect(parsed.summary).toBe('Weekly Planning');
    expect(parsed.start).toBe('2026-03-20T10:00:00Z');
    expect(parsed.end).toBe('2026-03-20T11:00:00Z');
    expect(parsed.location).toBe('Conference Room A');
    expect(parsed.description).toBe('Full description text here, no truncation applied even if very long.');
    expect(parsed.attendees).toEqual([
      { email: 'alice@example.com', responseStatus: 'accepted' },
      { email: 'bob@example.com', responseStatus: 'declined' },
      { email: 'carol@example.com', responseStatus: 'needsAction' },
    ]);
    expect(parsed.recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=FR']);
    expect(parsed.reminders).toEqual({
      useDefault: false,
      overrides: [{ method: 'email', minutes: 30 }, { method: 'popup', minutes: 10 }],
    });
    expect(parsed.status).toBe('confirmed');
    expect(parsed.hangoutLink).toBe('https://meet.google.com/xyz');
  });

  it('uses primary as default calendar_id when passed explicitly', async () => {
    mockEventsGet.mockResolvedValueOnce({
      data: {
        id: 'evt-123',
        summary: 'Simple Event',
        start: { dateTime: '2026-03-21T09:00:00Z' },
        end: { dateTime: '2026-03-21T09:30:00Z' },
      },
    });

    registerGetEvent(server as any, calendar as any);
    await server.call('calendar_get_event', {
      calendar_id: 'primary',
      event_id: 'evt-123',
    });

    expect(mockEventsGet).toHaveBeenCalledWith({
      calendarId: 'primary',
      eventId: 'evt-123',
    });
  });

  it('passes custom calendar_id to the API', async () => {
    mockEventsGet.mockResolvedValueOnce({
      data: {
        id: 'evt-xyz',
        summary: 'Custom Cal Event',
        start: { dateTime: '2026-04-01T14:00:00Z' },
        end: { dateTime: '2026-04-01T15:00:00Z' },
      },
    });

    registerGetEvent(server as any, calendar as any);
    await server.call('calendar_get_event', {
      calendar_id: 'team@example.com',
      event_id: 'evt-xyz',
    });

    expect(mockEventsGet).toHaveBeenCalledWith({
      calendarId: 'team@example.com',
      eventId: 'evt-xyz',
    });
  });

  it('returns isError true when the API call fails', async () => {
    mockEventsGet.mockRejectedValueOnce(
      Object.assign(new Error('Not Found'), { response: { status: 404 } }),
    );

    registerGetEvent(server as any, calendar as any);
    const result = await server.call('calendar_get_event', {
      calendar_id: 'primary',
      event_id: 'nonexistent-id',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('not found');
  });
});
