import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerUpdateEvent } from './update-event.js';
import { createMockServer } from './test-helpers.js';

const mockEventsPatch = vi.fn();
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: { patch: mockEventsPatch } })) },
}));

describe('registerUpdateEvent', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool', () => {
    registerUpdateEvent(server as any, calendar as any);
    expect(server.has('calendar_update_event')).toBe(true);
  });

  it('uses events.patch with only provided fields', async () => {
    mockEventsPatch.mockResolvedValueOnce({
      data: { id: 'evt-1', summary: 'Updated Title', start: { dateTime: '2026-03-25T14:00:00Z' }, end: { dateTime: '2026-03-25T15:00:00Z' }, status: 'confirmed' },
    });

    registerUpdateEvent(server as any, calendar as any);
    await server.call('calendar_update_event', { event_id: 'evt-1', summary: 'Updated Title' });

    const callArgs = mockEventsPatch.mock.calls[0][0];
    expect(callArgs.eventId).toBe('evt-1');
    expect(callArgs.calendarId).toBe('primary');
    expect(callArgs.requestBody).toEqual({ summary: 'Updated Title' });
  });

  it('does not include omitted fields in requestBody', async () => {
    mockEventsPatch.mockResolvedValueOnce({
      data: { id: 'evt-1', summary: 'Test', start: { dateTime: '2026-03-25T14:00:00Z' }, end: { dateTime: '2026-03-25T15:00:00Z' } },
    });

    registerUpdateEvent(server as any, calendar as any);
    await server.call('calendar_update_event', { event_id: 'evt-1', location: 'New Room' });

    const body = mockEventsPatch.mock.calls[0][0].requestBody;
    expect(body).toEqual({ location: 'New Room' });
    expect(body).not.toHaveProperty('summary');
    expect(body).not.toHaveProperty('start');
    expect(body).not.toHaveProperty('description');
  });

  it('validates provided email addresses', async () => {
    registerUpdateEvent(server as any, calendar as any);
    const result = await server.call('calendar_update_event', { event_id: 'evt-1', attendees: ['bad-email'] }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Invalid email');
    expect(mockEventsPatch).not.toHaveBeenCalled();
  });

  it('validates provided date fields', async () => {
    registerUpdateEvent(server as any, calendar as any);
    const result = await server.call('calendar_update_event', { event_id: 'evt-1', start: 'not-a-date' }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Invalid date format');
    expect(mockEventsPatch).not.toHaveBeenCalled();
  });

  it('returns formatEventDetail of updated event', async () => {
    mockEventsPatch.mockResolvedValueOnce({
      data: {
        id: 'evt-1', summary: 'Updated',
        start: { dateTime: '2026-03-25T14:00:00Z' }, end: { dateTime: '2026-03-25T15:00:00Z' },
        attendees: [{ email: 'a@b.com', responseStatus: 'accepted' }],
        reminders: { useDefault: true }, status: 'confirmed',
      },
    });

    registerUpdateEvent(server as any, calendar as any);
    const result = await server.call('calendar_update_event', { event_id: 'evt-1', summary: 'Updated' }) as any;

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.id).toBe('evt-1');
    expect(parsed.attendees).toEqual([{ email: 'a@b.com', responseStatus: 'accepted' }]);
  });

  it('rejects start after end when both provided', async () => {
    registerUpdateEvent(server as any, calendar as any);
    const result = await server.call('calendar_update_event', {
      event_id: 'evt-1', start: '2026-03-25T16:00:00Z', end: '2026-03-25T14:00:00Z',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('start must be before end');
    expect(mockEventsPatch).not.toHaveBeenCalled();
  });

  it('uses sendUpdates none when send_notifications is false', async () => {
    mockEventsPatch.mockResolvedValueOnce({
      data: { id: 'evt-1', summary: 'Test', start: { dateTime: '2026-03-25T14:00:00Z' }, end: { dateTime: '2026-03-25T15:00:00Z' } },
    });

    registerUpdateEvent(server as any, calendar as any);
    await server.call('calendar_update_event', { event_id: 'evt-1', summary: 'Test', send_notifications: false });

    expect(mockEventsPatch).toHaveBeenCalledWith(expect.objectContaining({ sendUpdates: 'none' }));
  });
});
