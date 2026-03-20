import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler } from '../utils/errors.js';
import { formatCalendar } from '../utils/format.js';

export function registerListCalendars(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_list_calendars',
    'List all calendars the user has access to. Returns id, name, timezone, color, and access role (owner/reader/writer).',
    {},
    () =>
      safeToolHandler(async () => {
        const response = await calendar.calendarList.list();
        const calendars = (response.data.items ?? []).map(formatCalendar);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ calendars }, null, 2) }],
        };
      }),
  );
}
