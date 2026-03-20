import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { validateEnv } from './auth/env.js';
import { createCalendarClient, validateCredentials } from './auth/client.js';
import { createServer } from './server.js';
import { logger } from './utils/logger.js';

async function main() {
  const credentials = validateEnv();
  const client = createCalendarClient(credentials);
  await validateCredentials(client.calendar);

  const server = createServer(client);
  const transport = new StdioServerTransport();
  await server.connect(transport);

  logger.info('Calendar MCP Server started');

  const gracefulShutdown = async () => {
    logger.info('Calendar MCP Server shutting down');
    await server.close();
    process.exit(0);
  };

  process.on('SIGINT', gracefulShutdown);
  process.on('SIGTERM', gracefulShutdown);
}

main().catch((error) => {
  logger.error(
    error instanceof Error ? error.message : 'Unknown error',
  );
  process.exit(1);
});
