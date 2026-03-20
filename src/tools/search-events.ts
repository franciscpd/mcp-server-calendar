import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler } from '../utils/errors.js';
import { formatEvent, buildPagination } from '../utils/format.js';

export function registerSearchEvents(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_search_events',
    'Search events by text query across summaries, descriptions, locations, and attendee names. Searches all time by default. Use time_min/time_max to limit the range. Use page_token for pagination.',
    {
      calendar_id: z.string().default('primary').describe('Calendar ID to search'),
      query: z.string().describe('Free-text search query'),
      time_min: z.string().optional().describe('Optional start of time range (ISO 8601)'),
      time_max: z.string().optional().describe('Optional end of time range (ISO 8601)'),
      max_results: z.number().min(1).max(2500).default(10).describe('Max events per page (1-2500)'),
      page_token: z.string().optional().describe('Page token for fetching next page'),
    },
    (params) =>
      safeToolHandler(async () => {
        const response = await calendar.events.list({
          calendarId: params.calendar_id,
          q: params.query,
          timeMin: params.time_min,
          timeMax: params.time_max,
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
