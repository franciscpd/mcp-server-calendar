import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler } from '../utils/errors.js';
import { formatEventDetail } from '../utils/format.js';

export function registerGetEvent(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_get_event',
    'Get full details of a calendar event by ID. Returns description, attendees with RSVP status, recurrence rules, and reminders. Use calendar_list_events or calendar_search_events to find event IDs.',
    {
      calendar_id: z.string().default('primary').describe('Calendar ID containing the event'),
      event_id: z.string().describe('Event ID to retrieve'),
    },
    (params) =>
      safeToolHandler(async () => {
        const response = await calendar.events.get({
          calendarId: params.calendar_id,
          eventId: params.event_id,
        });
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify(formatEventDetail(response.data), null, 2),
          }],
        };
      }),
  );
}
