import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerDeleteEvent } from './delete-event.js';
import { createMockServer } from './test-helpers.js';

const mockEventsGet = vi.fn();
const mockEventsDelete = vi.fn();
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: { get: mockEventsGet, delete: mockEventsDelete } })) },
}));

describe('registerDeleteEvent', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool', () => {
    registerDeleteEvent(server as any, calendar as any);
    expect(server.has('calendar_delete_event')).toBe(true);
  });

  it('pre-fetches event, deletes, and returns confirmation', async () => {
    mockEventsGet.mockResolvedValueOnce({ data: { id: 'evt-1', summary: 'Meeting to delete' } });
    mockEventsDelete.mockResolvedValueOnce({});

    registerDeleteEvent(server as any, calendar as any);
    const result = await server.call('calendar_delete_event', { event_id: 'evt-1' }) as any;

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed).toEqual({ deleted: true, event_id: 'evt-1', summary: 'Meeting to delete' });

    expect(mockEventsGet).toHaveBeenCalledWith({ calendarId: 'primary', eventId: 'evt-1' });
    expect(mockEventsDelete).toHaveBeenCalledWith({ calendarId: 'primary', eventId: 'evt-1', sendUpdates: 'all' });
  });

  it('returns friendly error when event not found (404 on get)', async () => {
    mockEventsGet.mockRejectedValueOnce(
      Object.assign(new Error('Not Found'), { response: { status: 404 } }),
    );

    registerDeleteEvent(server as any, calendar as any);
    const result = await server.call('calendar_delete_event', { event_id: 'nonexistent' }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('not found');
    expect(result.content[0].text).toContain('nonexistent');
    expect(mockEventsDelete).not.toHaveBeenCalled();
  });

  it('returns error when get succeeds but delete fails (403)', async () => {
    mockEventsGet.mockResolvedValueOnce({ data: { id: 'evt-1', summary: 'Protected Event' } });
    mockEventsDelete.mockRejectedValueOnce(
      Object.assign(new Error('Forbidden'), { response: { status: 403 } }),
    );

    registerDeleteEvent(server as any, calendar as any);
    const result = await server.call('calendar_delete_event', { event_id: 'evt-1' }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('permissions');
  });

  it('uses sendUpdates none when send_notifications is false', async () => {
    mockEventsGet.mockResolvedValueOnce({ data: { id: 'evt-1', summary: 'Silent Delete' } });
    mockEventsDelete.mockResolvedValueOnce({});

    registerDeleteEvent(server as any, calendar as any);
    await server.call('calendar_delete_event', { event_id: 'evt-1', send_notifications: false });

    expect(mockEventsDelete).toHaveBeenCalledWith(expect.objectContaining({ sendUpdates: 'none' }));
  });

  it('uses custom calendar_id', async () => {
    mockEventsGet.mockResolvedValueOnce({ data: { id: 'evt-1', summary: 'Test' } });
    mockEventsDelete.mockResolvedValueOnce({});

    registerDeleteEvent(server as any, calendar as any);
    await server.call('calendar_delete_event', { event_id: 'evt-1', calendar_id: 'work@group.calendar.google.com' });

    expect(mockEventsGet).toHaveBeenCalledWith({ calendarId: 'work@group.calendar.google.com', eventId: 'evt-1' });
    expect(mockEventsDelete).toHaveBeenCalledWith(expect.objectContaining({ calendarId: 'work@group.calendar.google.com' }));
  });
});
