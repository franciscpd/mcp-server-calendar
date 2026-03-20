import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler } from '../utils/errors.js';
import { formatEvent, buildPagination } from '../utils/format.js';

export function registerListEvents(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_list_events',
    'List events from a calendar within a date range. Defaults to next 7 days from primary calendar. Recurring events are expanded into individual instances. Use page_token for pagination.',
    {
      calendar_id: z.string().default('primary').describe('Calendar ID to list events from'),
      time_min: z.string().optional().describe('Start of time range (ISO 8601). Defaults to now'),
      time_max: z.string().optional().describe('End of time range (ISO 8601). Defaults to 7 days from time_min'),
      max_results: z.number().min(1).max(2500).default(10).describe('Max events per page (1-2500)'),
      page_token: z.string().optional().describe('Page token for fetching next page'),
    },
    (params) =>
      safeToolHandler(async () => {
        const timeMin = params.time_min ?? new Date().toISOString();
        const timeMax = params.time_max ?? new Date(new Date(timeMin).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

        const response = await calendar.events.list({
          calendarId: params.calendar_id,
          timeMin,
          timeMax,
          maxResults: params.max_results,
          singleEvents: true,
          orderBy: 'startTime',
          pageToken: params.page_token,
        });

        const events = (response.data.items ?? []).map(formatEvent);

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ events, ...buildPagination(response.data.nextPageToken) }, null, 2),
          }],
        };
      }),
  );
}
