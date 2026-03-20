import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler, toolError } from '../utils/errors.js';

interface GaxiosErrorLike {
  response?: { status?: number };
}

export function registerDeleteEvent(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_delete_event',
    'Delete a calendar event by ID. Google sends cancellation emails to attendees automatically (unless send_notifications is false). Use calendar_list_events or calendar_search_events to find event IDs.',
    {
      calendar_id: z.string().default('primary').describe('Calendar ID containing the event'),
      event_id: z.string().describe('Event ID to delete'),
      send_notifications: z.boolean().default(true).describe('Send cancellation emails to attendees'),
    },
    (params) =>
      safeToolHandler(async () => {
        const calendarId = params.calendar_id ?? 'primary';
        const sendNotifications = params.send_notifications ?? true;

        // Pre-fetch to get event summary for confirmation
        let summary: string;
        try {
          const event = await calendar.events.get({
            calendarId,
            eventId: params.event_id as string,
          });
          summary = event.data.summary ?? '(no title)';
        } catch (error) {
          const gaxios = error as Error & GaxiosErrorLike;
          if (gaxios.response?.status === 404) {
            return toolError(`Event not found: eventId='${params.event_id}' in calendar '${calendarId}'`);
          }
          throw error; // Re-throw for safeToolHandler to handle
        }

        // If delete throws (e.g., 404 race condition or 403), safeToolHandler catches via categorizeError.
        await calendar.events.delete({
          calendarId,
          eventId: params.event_id as string,
          sendUpdates: sendNotifications ? 'all' : 'none',
        });

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ deleted: true, event_id: params.event_id, summary }, null, 2),
          }],
        };
      }),
  );
}
