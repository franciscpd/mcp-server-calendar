import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerListEvents } from './list-events.js';

const mockEventsList = vi.fn();
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: { list: mockEventsList } })) },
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

describe('registerListEvents', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool with the correct name', () => {
    registerListEvents(server as any, calendar as any);
    expect(server.has('calendar_list_events')).toBe(true);
  });

  it('calls events.list with correct API params including singleEvents and orderBy', async () => {
    mockEventsList.mockResolvedValueOnce({ data: { items: [] } });

    registerListEvents(server as any, calendar as any);
    await server.call('calendar_list_events', {
      calendar_id: 'primary',
      time_min: '2026-03-20T00:00:00.000Z',
      time_max: '2026-03-27T00:00:00.000Z',
      max_results: 10,
    });

    expect(mockEventsList).toHaveBeenCalledWith({
      calendarId: 'primary',
      timeMin: '2026-03-20T00:00:00.000Z',
      timeMax: '2026-03-27T00:00:00.000Z',
      maxResults: 10,
      singleEvents: true,
      orderBy: 'startTime',
      pageToken: undefined,
    });
  });

  it('returns formatted events with pagination (next_page_token and has_more)', async () => {
    mockEventsList.mockResolvedValueOnce({
      data: {
        items: [
          {
            id: 'evt1',
            summary: 'Team Standup',
            start: { dateTime: '2026-03-20T09:00:00Z' },
            end: { dateTime: '2026-03-20T09:30:00Z' },
            location: 'Zoom',
            description: 'Daily sync',
            attendees: [{ email: 'a@example.com' }, { email: 'b@example.com' }],
            status: 'confirmed',
            hangoutLink: 'https://meet.google.com/abc',
          },
        ],
        nextPageToken: 'token-abc',
      },
    });

    registerListEvents(server as any, calendar as any);
    const result = await server.call('calendar_list_events', {
      calendar_id: 'primary',
      time_min: '2026-03-20T00:00:00.000Z',
      time_max: '2026-03-27T00:00:00.000Z',
      max_results: 10,
    }) as any;

    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0]).toEqual({
      id: 'evt1',
      summary: 'Team Standup',
      start: '2026-03-20T09:00:00Z',
      end: '2026-03-20T09:30:00Z',
      location: 'Zoom',
      description: 'Daily sync',
      attendeesCount: 2,
      status: 'confirmed',
      hangoutLink: 'https://meet.google.com/abc',
    });
    expect(parsed.next_page_token).toBe('token-abc');
    expect(parsed.has_more).toBe(true);
  });

  it('passes custom params mapped to camelCase API fields', async () => {
    mockEventsList.mockResolvedValueOnce({ data: { items: [] } });

    registerListEvents(server as any, calendar as any);
    await server.call('calendar_list_events', {
      calendar_id: 'cal123',
      time_min: '2026-04-01T00:00:00.000Z',
      time_max: '2026-04-08T00:00:00.000Z',
      max_results: 50,
      page_token: 'next-page-token',
    });

    expect(mockEventsList).toHaveBeenCalledWith({
      calendarId: 'cal123',
      timeMin: '2026-04-01T00:00:00.000Z',
      timeMax: '2026-04-08T00:00:00.000Z',
      maxResults: 50,
      singleEvents: true,
      orderBy: 'startTime',
      pageToken: 'next-page-token',
    });
  });

  it('returns empty events array with has_more: false when no results', async () => {
    mockEventsList.mockResolvedValueOnce({ data: { items: [] } });

    registerListEvents(server as any, calendar as any);
    const result = await server.call('calendar_list_events', {
      calendar_id: 'primary',
      time_min: '2026-03-20T00:00:00.000Z',
      time_max: '2026-03-27T00:00:00.000Z',
      max_results: 10,
    }) as any;

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.events).toEqual([]);
    expect(parsed.has_more).toBe(false);
    expect(parsed.next_page_token).toBeNull();
  });

  it('auto-computes timeMin (now) and timeMax (7 days from timeMin) when not provided', async () => {
    const fakeNow = new Date('2026-03-20T12:00:00.000Z');
    vi.setSystemTime(fakeNow);
    mockEventsList.mockResolvedValueOnce({ data: { items: [] } });

    registerListEvents(server as any, calendar as any);
    await server.call('calendar_list_events', {
      calendar_id: 'primary',
      max_results: 10,
    });

    const expectedTimeMin = '2026-03-20T12:00:00.000Z';
    const expectedTimeMax = '2026-03-27T12:00:00.000Z';

    expect(mockEventsList).toHaveBeenCalledWith(
      expect.objectContaining({
        timeMin: expectedTimeMin,
        timeMax: expectedTimeMax,
      }),
    );

    vi.useRealTimers();
  });

  it('returns toolError when the API call fails', async () => {
    mockEventsList.mockRejectedValueOnce(
      Object.assign(new Error('Unauthorized'), { response: { status: 401 } }),
    );

    registerListEvents(server as any, calendar as any);
    const result = await server.call('calendar_list_events', {
      calendar_id: 'primary',
      max_results: 10,
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Authentication failed');
  });
});
