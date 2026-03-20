import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler } from '../utils/errors.js';
import { formatFreeBusy } from '../utils/format.js';

export function registerGetFreebusy(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_get_freebusy',
    'Check free/busy availability for one or more calendars within a time range. Returns busy time blocks per calendar. Calendars with no events return empty busy arrays.',
    {
      time_min: z.string().describe('Start of time range (ISO 8601)'),
      time_max: z.string().describe('End of time range (ISO 8601)'),
      calendar_ids: z.array(z.string()).default(['primary']).describe('Calendar IDs to check availability for'),
    },
    (params) =>
      safeToolHandler(async () => {
        const response = await calendar.freebusy.query({
          requestBody: {
            timeMin: params.time_min,
            timeMax: params.time_max,
            items: params.calendar_ids.map((id) => ({ id })),
          },
        });

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify(formatFreeBusy(response.data), null, 2),
          }],
        };
      }),
  );
}
