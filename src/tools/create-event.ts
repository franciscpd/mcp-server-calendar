import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler } from '../utils/errors.js';
import { formatEventDetail } from '../utils/format.js';
import { validateDateInput, buildEventDateTime, isAllDay, calculateAllDayEnd } from '../utils/date.js';
import { validateEmail, validateNotEmpty, validateTimeRange, validateDateTypeMatch } from '../utils/validation.js';

export function registerCreateEvent(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_create_event',
    'Create a new calendar event. Supports timed events (ISO 8601 with timezone) and all-day events (date string). When attendees are provided, Google sends invitation emails automatically (unless send_notifications is false).',
    {
      calendar_id: z.string().default('primary').describe('Calendar ID to create event in'),
      summary: z.string().describe('Event title'),
      start: z.string().describe('Start time (ISO 8601). All-day: "2026-03-25". Timed: "2026-03-25T14:00:00-03:00"'),
      end: z.string().optional().describe('End time (ISO 8601). Required for timed events. All-day: auto-calculated as start+1 day if omitted'),
      description: z.string().optional().describe('Event description'),
      location: z.string().optional().describe('Event location'),
      attendees: z.array(z.string()).optional().describe('Attendee email addresses'),
      recurrence: z.array(z.string()).optional().describe('RRULE strings for recurring events'),
      timezone: z.string().optional().describe('IANA timezone (e.g. "America/Sao_Paulo")'),
      reminders: z.array(z.object({
        method: z.enum(['email', 'popup']),
        minutes: z.number().int().min(0).max(40320),
      })).optional().describe('Override reminders'),
      visibility: z.enum(['default', 'public', 'private', 'confidential']).optional().describe('Event visibility'),
      color_id: z.string().optional().describe('Google Calendar color ID'),
      send_notifications: z.boolean().default(true).describe('Send invitation emails to attendees'),
    },
    (params) =>
      safeToolHandler(async () => {
        validateNotEmpty(params.summary, 'summary');
        validateDateInput(params.start);

        let end = params.end;
        if (end) {
          validateDateInput(end);
          validateDateTypeMatch(params.start, end);
          if (!isAllDay(params.start)) {
            validateTimeRange(params.start, end);
          }
        } else if (isAllDay(params.start)) {
          end = calculateAllDayEnd(params.start);
        } else {
          throw new Error('End time is required for timed events. Provide an end time or use date-only format for all-day events.');
        }

        if (params.attendees) {
          for (const email of params.attendees) {
            validateEmail(email);
          }
        }

        const startDt = { ...buildEventDateTime(params.start), ...(params.timezone ? { timeZone: params.timezone } : {}) };
        const endDt = { ...buildEventDateTime(end), ...(params.timezone ? { timeZone: params.timezone } : {}) };

        const requestBody: calendar_v3.Schema$Event = {
          summary: params.summary,
          start: startDt,
          end: endDt,
        };

        if (params.description) requestBody.description = params.description;
        if (params.location) requestBody.location = params.location;
        if (params.attendees) requestBody.attendees = params.attendees.map((email) => ({ email }));
        if (params.recurrence) requestBody.recurrence = params.recurrence;
        if (params.reminders) {
          requestBody.reminders = { useDefault: false, overrides: params.reminders };
        }
        if (params.visibility) requestBody.visibility = params.visibility;
        if (params.color_id) requestBody.colorId = params.color_id;

        const response = await calendar.events.insert({
          calendarId: params.calendar_id ?? 'primary',
          sendUpdates: params.send_notifications ? 'all' : 'none',
          requestBody,
        });

        return {
          content: [{ type: 'text' as const, text: JSON.stringify(formatEventDetail(response.data), null, 2) }],
        };
      }),
  );
}
