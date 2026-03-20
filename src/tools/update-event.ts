import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler } from '../utils/errors.js';
import { formatEventDetail } from '../utils/format.js';
import { validateDateInput, buildEventDateTime, isAllDay } from '../utils/date.js';
import { validateEmail, validateNotEmpty, validateTimeRange, validateDateTypeMatch } from '../utils/validation.js';

export function registerUpdateEvent(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_update_event',
    'Update an existing calendar event. Only specified fields are changed (patch semantics). Omitted fields remain unchanged. Use calendar_list_events or calendar_search_events to find event IDs.',
    {
      calendar_id: z.string().default('primary').describe('Calendar ID containing the event'),
      event_id: z.string().describe('Event ID to update'),
      summary: z.string().optional().describe('New event title'),
      start: z.string().optional().describe('New start time (ISO 8601)'),
      end: z.string().optional().describe('New end time (ISO 8601)'),
      description: z.string().optional().describe('New description'),
      location: z.string().optional().describe('New location'),
      attendees: z.array(z.string()).optional().describe('Replace attendee list (email addresses)'),
      recurrence: z.array(z.string()).optional().describe('Replace recurrence rules'),
      timezone: z.string().optional().describe('IANA timezone'),
      reminders: z.array(z.object({
        method: z.enum(['email', 'popup']),
        minutes: z.number().int().min(0).max(40320),
      })).optional().describe('Replace reminders'),
      visibility: z.enum(['default', 'public', 'private', 'confidential']).optional().describe('New visibility'),
      color_id: z.string().optional().describe('New color ID'),
      send_notifications: z.boolean().default(true).describe('Send update emails to attendees'),
    },
    (params) =>
      safeToolHandler(async () => {
        if (params.summary !== undefined) validateNotEmpty(params.summary, 'summary');
        if (params.start) validateDateInput(params.start);
        if (params.end) validateDateInput(params.end);
        if (params.start && params.end) {
          validateDateTypeMatch(params.start, params.end);
          if (!isAllDay(params.start)) {
            validateTimeRange(params.start, params.end);
          }
        }
        if (params.attendees) {
          for (const email of params.attendees) {
            validateEmail(email);
          }
        }

        const requestBody: calendar_v3.Schema$Event = {};

        if (params.summary !== undefined) requestBody.summary = params.summary;
        if (params.start) {
          requestBody.start = { ...buildEventDateTime(params.start), ...(params.timezone ? { timeZone: params.timezone } : {}) };
        }
        if (params.end) {
          requestBody.end = { ...buildEventDateTime(params.end), ...(params.timezone ? { timeZone: params.timezone } : {}) };
        }
        if (params.description !== undefined) requestBody.description = params.description;
        if (params.location !== undefined) requestBody.location = params.location;
        if (params.attendees) requestBody.attendees = params.attendees.map((email) => ({ email }));
        if (params.recurrence) requestBody.recurrence = params.recurrence;
        if (params.reminders) {
          requestBody.reminders = { useDefault: false, overrides: params.reminders };
        }
        if (params.visibility) requestBody.visibility = params.visibility;
        if (params.color_id) requestBody.colorId = params.color_id;

        const calendarId = params.calendar_id ?? 'primary';
        const response = await calendar.events.patch({
          calendarId,
          eventId: params.event_id,
          sendUpdates: (params.send_notifications ?? true) ? 'all' : 'none',
          requestBody,
        });

        return {
          content: [{ type: 'text' as const, text: JSON.stringify(formatEventDetail(response.data), null, 2) }],
        };
      }),
  );
}
