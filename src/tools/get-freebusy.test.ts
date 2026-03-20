import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerGetFreebusy } from './get-freebusy.js';

const mockFreebusyQuery = vi.fn();
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ freebusy: { query: mockFreebusyQuery } })) },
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

describe('registerGetFreebusy', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool with the correct name', () => {
    registerGetFreebusy(server as any, calendar as any);
    expect(server.has('calendar_get_freebusy')).toBe(true);
  });

  it('queries freebusy with explicit calendar_ids: [primary] and returns busy blocks', async () => {
    mockFreebusyQuery.mockResolvedValueOnce({
      data: {
        calendars: {
          primary: {
            busy: [
              { start: '2026-03-20T09:00:00Z', end: '2026-03-20T10:00:00Z' },
              { start: '2026-03-20T14:00:00Z', end: '2026-03-20T15:00:00Z' },
            ],
          },
        },
      },
    });

    registerGetFreebusy(server as any, calendar as any);
    const result = await server.call('calendar_get_freebusy', {
      time_min: '2026-03-20T00:00:00Z',
      time_max: '2026-03-21T00:00:00Z',
      calendar_ids: ['primary'],
    }) as any;

    expect(mockFreebusyQuery).toHaveBeenCalledWith({
      requestBody: {
        timeMin: '2026-03-20T00:00:00Z',
        timeMax: '2026-03-21T00:00:00Z',
        items: [{ id: 'primary' }],
      },
    });

    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.calendars.primary.busy).toHaveLength(2);
    expect(parsed.calendars.primary.busy[0]).toEqual({
      start: '2026-03-20T09:00:00Z',
      end: '2026-03-20T10:00:00Z',
    });
  });

  it('accepts multiple calendar_ids and maps them to items: [{ id }]', async () => {
    mockFreebusyQuery.mockResolvedValueOnce({
      data: {
        calendars: {
          'cal1@example.com': {
            busy: [{ start: '2026-03-20T09:00:00Z', end: '2026-03-20T10:00:00Z' }],
          },
          'cal2@example.com': {
            busy: [],
          },
        },
      },
    });

    registerGetFreebusy(server as any, calendar as any);
    await server.call('calendar_get_freebusy', {
      time_min: '2026-03-20T00:00:00Z',
      time_max: '2026-03-21T00:00:00Z',
      calendar_ids: ['cal1@example.com', 'cal2@example.com'],
    });

    expect(mockFreebusyQuery).toHaveBeenCalledWith({
      requestBody: {
        timeMin: '2026-03-20T00:00:00Z',
        timeMax: '2026-03-21T00:00:00Z',
        items: [{ id: 'cal1@example.com' }, { id: 'cal2@example.com' }],
      },
    });
  });

  it('includes calendars with empty busy blocks', async () => {
    mockFreebusyQuery.mockResolvedValueOnce({
      data: {
        calendars: {
          'free-cal': {
            busy: [],
          },
        },
      },
    });

    registerGetFreebusy(server as any, calendar as any);
    const result = await server.call('calendar_get_freebusy', {
      time_min: '2026-03-20T00:00:00Z',
      time_max: '2026-03-21T00:00:00Z',
      calendar_ids: ['free-cal'],
    }) as any;

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.calendars['free-cal']).toBeDefined();
    expect(parsed.calendars['free-cal'].busy).toEqual([]);
  });

  it('returns toolError when the API call fails', async () => {
    mockFreebusyQuery.mockRejectedValueOnce(
      Object.assign(new Error('Unauthorized'), { response: { status: 401 } }),
    );

    registerGetFreebusy(server as any, calendar as any);
    const result = await server.call('calendar_get_freebusy', {
      time_min: '2026-03-20T00:00:00Z',
      time_max: '2026-03-21T00:00:00Z',
      calendar_ids: ['primary'],
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Authentication failed');
  });
});
