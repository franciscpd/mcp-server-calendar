import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerListCalendars } from './list-calendars.js';

const mockCalendarList = { list: vi.fn() };
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ calendarList: mockCalendarList })) },
}));

type ToolHandler = () => Promise<unknown>;

function createMockServer() {
  const handlers = new Map<string, ToolHandler>();
  return {
    tool(name: string, _description: string, _schema: unknown, handler: ToolHandler) {
      handlers.set(name, handler);
    },
    call(name: string) {
      const handler = handlers.get(name);
      if (!handler) throw new Error(`Tool "${name}" not registered`);
      return handler();
    },
    has(name: string) {
      return handlers.has(name);
    },
  };
}

describe('registerListCalendars', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool with the correct name', () => {
    registerListCalendars(server as any, calendar as any);
    expect(server.has('calendar_list_calendars')).toBe(true);
  });

  it('returns formatted calendars with accessRole', async () => {
    mockCalendarList.list.mockResolvedValueOnce({
      data: {
        items: [
          {
            id: 'cal1',
            summary: 'Work',
            primary: true,
            timeZone: 'America/Sao_Paulo',
            backgroundColor: '#4285f4',
            accessRole: 'owner',
          },
          {
            id: 'cal2',
            summary: 'Personal',
            primary: false,
            timeZone: 'America/New_York',
            backgroundColor: '#0b8043',
            accessRole: 'reader',
          },
        ],
      },
    });

    registerListCalendars(server as any, calendar as any);
    const result = await server.call('calendar_list_calendars') as any;

    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.calendars).toHaveLength(2);
    expect(parsed.calendars[0]).toEqual({
      id: 'cal1',
      summary: 'Work',
      primary: true,
      timeZone: 'America/Sao_Paulo',
      backgroundColor: '#4285f4',
      accessRole: 'owner',
    });
    expect(parsed.calendars[1]).toEqual({
      id: 'cal2',
      summary: 'Personal',
      primary: false,
      timeZone: 'America/New_York',
      backgroundColor: '#0b8043',
      accessRole: 'reader',
    });
  });

  it('returns empty array when no calendars', async () => {
    mockCalendarList.list.mockResolvedValueOnce({
      data: { items: [] },
    });

    registerListCalendars(server as any, calendar as any);
    const result = await server.call('calendar_list_calendars') as any;

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.calendars).toEqual([]);
  });

  it('returns empty array when items is undefined', async () => {
    mockCalendarList.list.mockResolvedValueOnce({
      data: {},
    });

    registerListCalendars(server as any, calendar as any);
    const result = await server.call('calendar_list_calendars') as any;

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.calendars).toEqual([]);
  });

  it('returns toolError when the API call fails', async () => {
    mockCalendarList.list.mockRejectedValueOnce(
      Object.assign(new Error('Unauthorized'), { response: { status: 401 } }),
    );

    registerListCalendars(server as any, calendar as any);
    const result = await server.call('calendar_list_calendars') as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Authentication failed');
  });
});
