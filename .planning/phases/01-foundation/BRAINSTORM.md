# Phase 1: Foundation — Design Spec

**Date:** 2026-03-19
**Approach:** B — Clone Gmail server + targeted improvements
**Status:** Approved

## Overview

Build the foundation layer for the Google Calendar MCP server: OAuth2 authentication with mutex-protected token refresh, STDIO transport, structured error handling, stderr logging, and Calendar-specific date/format utilities. Mirrors the `@franciscpd/gmail-mcp-server` architecture with three improvements: robust error categorization (GaxiosError status codes instead of string matching), generic credential validation messages (no internal error leakage), and graceful shutdown handling.

## File Structure

```
src/
├── auth/
│   ├── env.ts              # validateEnv() → CalendarCredentials
│   └── client.ts           # createCalendarClient(), validateCredentials()
├── utils/
│   ├── errors.ts           # safeToolHandler, toolError, categorizeError
│   ├── logger.ts           # stderr logger with timestamps
│   ├── date.ts             # ISO 8601 parsing, all-day detection, EventDateTime builder
│   └── format.ts           # Event/calendar/freebusy formatting for AI consumption
├── tools/
│   └── register.ts         # registerTools() — skeleton, populated in Phase 2-3
├── server.ts               # createServer(client) → McpServer
└── index.ts                # Entry point: env → client → validate → server → stdio
```

## Component Designs

### 1. `auth/env.ts` — Environment Validation

**Pattern:** Identical to Gmail server, variables renamed.

```typescript
interface CalendarCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

const REQUIRED_VARS = [
  'GOOGLE_CALENDAR_CLIENT_ID',
  'GOOGLE_CALENDAR_CLIENT_SECRET',
  'GOOGLE_CALENDAR_REFRESH_TOKEN',
] as const;
```

- `EnvValidationError` extends Error with `missing: string[]` property
- `validateEnv()` checks all 3 vars, lists ALL missing in one error (not fail-on-first)
- Error format: `"Missing required environment variables:\n  - VAR1\n  - VAR2\n\nSet these variables and restart."`

### 2. `auth/client.ts` — OAuth2 Client + Credential Validation

**Pattern:** Gmail server base with improved error messages.

```typescript
interface CalendarClient {
  calendar: calendar_v3.Calendar;
  auth: OAuth2Client;
}
```

**`createCalendarClient(credentials)`:**
1. `new OAuth2Client(clientId, clientSecret)`
2. `setCredentials({ refresh_token: refreshToken })`
3. Wrap `refreshAccessToken` with `async-mutex` Mutex
4. Listen `'tokens'` event → `logger.debug('Access token refreshed')`
5. `google.calendar({ version: 'v3', auth })` → return `{ calendar, auth }`

**`validateCredentials(calendar)`:**
- Probe: `calendarList.list({ maxResults: 1 })`
- Success: extract email from primary calendar item, log `"Authenticated as {email}"`
- **IMPROVEMENT vs Gmail:** On failure, throw `CredentialValidationError` with GENERIC message:
  ```
  "Failed to validate Google Calendar credentials.
   Check that your OAuth2 credentials are correct and the Calendar API is enabled in your Google Cloud project."
  ```
  Does NOT expose `error.message` internals (Gmail server does).

### 3. `utils/errors.ts` — Error Handling

**Pattern:** Gmail server base with improved categorization.

```typescript
const ErrorCategory = {
  AUTH: 'Authentication failed. Check your OAuth credentials.',
  FORBIDDEN: 'Insufficient permissions. Ensure the Calendar API is enabled and the correct scopes are granted.',
  RATE_LIMIT: 'Calendar API rate limit exceeded. Try again in a few seconds.',
  BAD_REQUEST: (detail: string) => `Bad request: ${detail}`,
  NOT_FOUND: (resource: string) => `${resource} not found.`,
  VALIDATION: (detail: string) => `Invalid parameter: ${detail}`,
  NETWORK: 'Failed to connect to Calendar API. Check your network.',
} as const;
```

**`categorizeError(error)`:**
- **IMPROVEMENT vs Gmail:** Check `GaxiosError.response?.status` (numeric) instead of string matching on `.message`
- 400 → BAD_REQUEST (with error detail from response)
- 401 → AUTH (invalid/expired credentials)
- 403 → FORBIDDEN (insufficient permissions — different remediation than 401)
- 404 → NOT_FOUND (with calendarId/eventId context)
- 429 → RATE_LIMIT
- ENOTFOUND/ECONNREFUSED → NETWORK
- Other → **sanitized** error.message passthrough (truncate to 200 chars, strip any string matching env var patterns to prevent credential leakage — AUTH-04 compliance)

**`toolError(message)`:** Returns `{ isError: true, content: [{ type: 'text', text: message }] }`

**`safeToolHandler(fn)`:** try/catch wrapper, returns `toolError(categorizeError(error))` on failure. Server never crashes.

### 4. `utils/logger.ts` — Structured Stderr Logger

**Pattern:** Gmail server with `[calendar-mcp]` prefix.

```typescript
// Format: [calendar-mcp] 2026-03-19T18:30:00Z LEVEL message
// Levels: error(0), warn(1), info(2), debug(3)
// Default: info (via LOG_LEVEL env var)
// Output: process.stderr.write()
```

### 5. `utils/date.ts` — Date Utilities (NEW)

Does not exist in Gmail server. Calendar-specific.

**`isAllDay(value: string): boolean`**
- Detection: string does NOT contain `'T'` → all-day event
- **Precondition:** Only called after `validateDateInput()` passes — garbage input is rejected before this check

**`validateDateInput(value: string): void | throw`**
- Accepts: `YYYY-MM-DD` (all-day) or `YYYY-MM-DDTHH:MM:SS±HH:MM` / `YYYY-MM-DDTHH:MM:SSZ` (timed)
- **Syntactic validation only** — checks format via regex, does NOT validate semantic values (month 13, Feb 30). Google API rejects semantically invalid dates with a 400 error, which `categorizeError` handles.
- Rejects: natural language, locale formats, datetime without timezone offset
- Error: `"Invalid date format: '{value}'. Expected ISO 8601: '2026-03-20' (all-day) or '2026-03-20T14:00:00-03:00' (timed)."`

**`buildEventDateTime(value: string): EventDateTime`**
- All-day → `{ date: "2026-03-20" }`
- Timed → `{ dateTime: "2026-03-20T14:00:00-03:00" }`

**`calculateAllDayEnd(startDate: string): string`**
- `"2026-03-20"` → `"2026-03-21"` (Google exclusive-end encoding)
- Used when agent provides start date without end for all-day events

### 6. `utils/format.ts` — Response Formatting (NEW)

Does not exist in Gmail server. Calendar-specific.

All formatting functions return **plain objects** (not strings). The tool handler calls `JSON.stringify(result, null, 2)` to produce the MCP text content. This keeps formatting and serialization as separate concerns.

**`formatEvent(event): FormattedEvent`** — Compact format for list/search results:
- Returns object with: id, summary, start, end, location, description (truncated to 200 chars), attendeesCount, status, hangoutLink

**`formatEventDetail(event): FormattedEventDetail`** — Full format for get-event:
- Returns object with all formatEvent fields + complete description, attendees array with RSVP status, recurrence rules, reminders

**`formatCalendar(cal): FormattedCalendar`** — Calendar list format:
- Returns object with: id, summary, primary, timeZone, backgroundColor

**`formatFreeBusy(data): FormattedFreeBusy`** — Free/busy response format:
- Returns object with busy blocks per calendar with start/end times
- Calendars with zero busy blocks in the queried range are included with an empty array (not omitted) — allows AI agent to confirm availability

### 7. `server.ts` — MCP Server

**Pattern:** Identical to Gmail server.

```typescript
function createServer(client: CalendarClient): McpServer {
  const server = new McpServer({ name: 'calendar-mcp-server', version });
  registerTools(server, client.calendar);
  return server;
}
```

### 8. `tools/register.ts` — Tool Registration Skeleton

Empty in Phase 1. Populated in Phase 2-3.

```typescript
function registerTools(server: McpServer, calendar: calendar_v3.Calendar): void {
  // Tools registered in Phase 2 (read) and Phase 3 (write)
}
```

### 9. `index.ts` — Entry Point

**Pattern:** Gmail server base with shutdown handler (IMPROVEMENT).

```typescript
// main():
//   1. validateEnv() → credentials
//   2. createCalendarClient(credentials) → client
//   3. validateCredentials(client.calendar) → email
//   4. createServer(client) → server
//   5. server.connect(new StdioServerTransport())
//   6. logger.info('Calendar MCP Server started')
//
// Shutdown handler (NEW — Gmail doesn't have this):
//   process.on('SIGINT', gracefulShutdown)
//   process.on('SIGTERM', gracefulShutdown)
//   gracefulShutdown():
//     logger.info('Calendar MCP Server shutting down')
//     await server.close()
//     process.exit(0)
//
// main().catch():
//     logger.error(error.message)
//     process.exit(1)
```

## Configuration Files

### `package.json`

```json
{
  "name": "@franciscpd/calendar-mcp-server",
  "version": "0.1.0",
  "description": "MCP server for Google Calendar — read, search, create, update, and delete events via AI agents",
  "type": "module",
  "bin": { "calendar-mcp-server": "dist/index.js" },
  "main": "dist/index.js",
  "files": ["dist"],
  "engines": { "node": ">=22" },
  "license": "MIT",
  "author": "franciscpd",
  "keywords": ["mcp", "google-calendar", "ai", "calendar", "model-context-protocol"],
  "repository": {
    "type": "git",
    "url": "git+https://github.com/franciscpd/mcp-server-calendar.git"
  },
  "bugs": { "url": "https://github.com/franciscpd/mcp-server-calendar/issues" },
  "homepage": "https://github.com/franciscpd/mcp-server-calendar#readme",
  "scripts": {
    "build": "tsup",
    "dev": "tsup --watch",
    "start": "node dist/index.js",
    "test": "vitest run",
    "test:coverage": "vitest run --coverage",
    "prepublishOnly": "npm run build && npm test"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.27.1",
    "async-mutex": "^0.5.0",
    "google-auth-library": "^10.6.2",
    "googleapis": "^171.4.0",
    "zod": "^4.3.6"
  },
  "devDependencies": {
    "@types/node": "^25.5.0",
    "@vitest/coverage-v8": "^4.1.0",
    "tsup": "^8.5.1",
    "typescript": "^5.9.3",
    "vitest": "^4.1.0"
  }
}
```

### `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2024",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "esModuleInterop": true,
    "strict": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src",
    "declaration": false,
    "resolveJsonModule": true,
    "isolatedModules": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

### `tsup.config.ts`

```typescript
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'es2024',
  dts: false,
  clean: true,
  sourcemap: false,
  banner: { js: '#!/usr/bin/env node' },
});
```

### `vitest.config.ts`

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
    },
  },
});
```

### `.gitignore`

```
node_modules/
dist/
coverage/
*.tsbuildinfo
```

## Improvements Over Gmail Server

| Area | Gmail Pattern | Calendar Improvement | Why |
|------|--------------|---------------------|-----|
| Error categorization | String matching on `.message` (`includes('401')`) | Check `GaxiosError.response?.status` numeric field; split 401 vs 403 | More reliable — error messages can change, status codes don't; 401 and 403 have different remediation |
| Error passthrough | Raw `error.message` passthrough | Sanitized + truncated fallback (AUTH-04 compliance) | Prevents accidental credential leakage in unexpected error messages |
| Credential validation error | Exposes `error.message` internal detail | Generic message + hint to check credentials/API | Security — don't leak internal errors; UX — actionable hint |
| Shutdown handling | None — process just dies | SIGINT/SIGTERM handler with log message | Clean shutdown confirmation for debugging |
| Missing env vars error | Single line listing vars | Multi-line with each var on its own line | Readability when multiple vars are missing |
| NOT_FOUND errors | Generic Google error passthrough | Include calendarId/eventId in message | AI agent can correlate errors with specific operations |
| `zod` dependency | Not listed (implicit peer) | Explicit direct dependency | Controls version, prevents SDK/app Zod version mismatch |

## Testing Strategy

- Unit tests for `auth/env.ts`: missing vars, partial vars, all present
- Unit tests for `utils/date.ts`: all-day detection, timed detection, invalid formats, exclusive-end calculation
- Unit tests for `utils/errors.ts`: each error category, unknown errors, safeToolHandler catch behavior
- Unit tests for `utils/format.ts`: event formatting, calendar formatting, freebusy formatting
- Mock `googleapis` for `auth/client.ts` credential validation tests
- Integration-style test: `index.ts` startup flow with mocked Google API

## Success Criteria (from ROADMAP.md)

1. Running with missing env exits with code 1 and descriptive message naming missing variables
2. Running with valid credentials prints startup confirmation to stderr, no stdout output
3. Tool errors return MCP error response without crashing the server
4. All-day events have end date exactly one day after start (exclusive-end)
5. Concurrent tool calls don't trigger parallel token refresh races (mutex enforced)

---

*Design spec for Phase 1: Foundation*
*Approved: 2026-03-19*
