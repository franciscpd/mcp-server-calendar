import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { registerListCalendars } from './list-calendars.js';
import { registerListEvents } from './list-events.js';
import { registerGetEvent } from './get-event.js';
import { registerSearchEvents } from './search-events.js';
import { registerGetFreebusy } from './get-freebusy.js';
import { registerDeleteEvent } from './delete-event.js';

export function registerTools(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  registerListCalendars(server, calendar);
  registerListEvents(server, calendar);
  registerGetEvent(server, calendar);
  registerSearchEvents(server, calendar);
  registerGetFreebusy(server, calendar);
  registerDeleteEvent(server, calendar);
}
