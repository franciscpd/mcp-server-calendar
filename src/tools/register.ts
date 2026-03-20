import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';

export function registerTools(
  _server: McpServer,
  _calendar: calendar_v3.Calendar,
): void {
  // Tools registered in Phase 2 (read) and Phase 3 (write)
}
