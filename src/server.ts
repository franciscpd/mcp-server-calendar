import { createRequire } from 'node:module';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CalendarClient } from './auth/client.js';
import { registerTools } from './tools/register.js';

const require = createRequire(import.meta.url);
const { version } = require('../package.json') as { version: string };

export function createServer(client: CalendarClient): McpServer {
  const server = new McpServer({
    name: 'calendar-mcp-server',
    version,
  });

  registerTools(server, client.calendar);

  return server;
}
