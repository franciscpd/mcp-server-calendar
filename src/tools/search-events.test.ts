import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerSearchEvents } from './search-events.js';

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

describe('registerSearchEvents', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool with the correct name', () => {
    registerSearchEvents(server as any, calendar as any);
    expect(server.has('calendar_search_events')).toBe(true);
  });

  it('passes query to Google API as q parameter', async () => {
    mockEventsList.mockResolvedValueOnce({ data: { items: [] } });

    registerSearchEvents(server as any, calendar as any);
    await server.call('calendar_search_events', {
      calendar_id: 'primary',
      query: 'team meeting',
      max_results: 10,
    });

    expect(mockEventsList).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'team meeting' }),
    );
  });

  it('does NOT set timeMin/timeMax by default when not passed', async () => {
    mockEventsList.mockResolvedValueOnce({ data: { items: [] } });

    registerSearchEvents(server as any, calendar as any);
    await server.call('calendar_search_events', {
      calendar_id: 'primary',
      query: 'standup',
      max_results: 10,
    });

    expect(mockEventsList).toHaveBeenCalledWith(
      expect.objectContaining({ timeMin: undefined, timeMax: undefined }),
    );
  });

  it('returns events with pagination (next_page_token and has_more)', async () => {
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
        nextPageToken: 'token-xyz',
      },
    });

    registerSearchEvents(server as any, calendar as any);
    const result = await server.call('calendar_search_events', {
      calendar_id: 'primary',
      query: 'standup',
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
    expect(parsed.next_page_token).toBe('token-xyz');
    expect(parsed.has_more).toBe(true);
  });

  it('passes optional time_min/time_max to API as timeMin/timeMax', async () => {
    mockEventsList.mockResolvedValueOnce({ data: { items: [] } });

    registerSearchEvents(server as any, calendar as any);
    await server.call('calendar_search_events', {
      calendar_id: 'primary',
      query: 'review',
      time_min: '2026-01-01T00:00:00Z',
      time_max: '2026-12-31T23:59:59Z',
      max_results: 10,
    });

    expect(mockEventsList).toHaveBeenCalledWith(
      expect.objectContaining({
        timeMin: '2026-01-01T00:00:00Z',
        timeMax: '2026-12-31T23:59:59Z',
      }),
    );
  });

  it('returns toolError when the API call fails', async () => {
    mockEventsList.mockRejectedValueOnce(
      Object.assign(new Error('Unauthorized'), { response: { status: 401 } }),
    );

    registerSearchEvents(server as any, calendar as any);
    const result = await server.call('calendar_search_events', {
      calendar_id: 'primary',
      query: 'anything',
      max_results: 10,
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Authentication failed');
  });
});
