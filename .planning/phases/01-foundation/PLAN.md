# Phase 1: Foundation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the auth, infrastructure, and utility foundation so the Calendar MCP server starts, validates credentials, handles errors safely, and provides date/format helpers for downstream tools.

**Architecture:** Clone Gmail server structure with targeted improvements — GaxiosError status code checking, generic credential validation messages, sanitized error passthrough, graceful shutdown. New `date.ts` and `format.ts` utilities for Calendar-specific needs.

**Tech Stack:** TypeScript 5.9, Node >=22, ESM, `@modelcontextprotocol/sdk` 1.27, `googleapis` 171, `google-auth-library` 10.6, `zod` 4.3, `async-mutex` 0.5, tsup 8.5, vitest 4.1

**Spec:** `.planning/phases/01-foundation/BRAINSTORM.md`
**Context:** `.planning/phases/01-foundation/01-CONTEXT.md`
**Reference:** `~/Projects/mcp-server-gmail/src/` (Gmail server patterns to mirror)

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `package.json` | Create | Dependencies, scripts, bin entry, metadata |
| `tsconfig.json` | Create | TypeScript compiler config (ES2024, ESM, strict) |
| `tsup.config.ts` | Create | Bundle config (single ESM file with shebang) |
| `vitest.config.ts` | Create | Test runner config (globals, v8 coverage) |
| `.gitignore` | Create | Ignore node_modules, dist, coverage |
| `src/utils/logger.ts` | Create | Stderr logger with levels and timestamps |
| `src/utils/errors.ts` | Create | safeToolHandler, toolError, categorizeError |
| `src/utils/date.ts` | Create | ISO 8601 validation, all-day detection, EventDateTime |
| `src/utils/format.ts` | Create | Event/calendar/freebusy formatting for AI |
| `src/auth/env.ts` | Create | Env var validation → CalendarCredentials |
| `src/auth/client.ts` | Create | OAuth2 client, mutex, credential validation |
| `src/tools/register.ts` | Create | Tool registration skeleton (empty Phase 1) |
| `src/server.ts` | Create | McpServer instantiation |
| `src/index.ts` | Create | Entry point, startup flow, shutdown handler |

---

### Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsup.config.ts`
- Create: `vitest.config.ts`
- Create: `.gitignore`

- [ ] **Step 1: Create `package.json`**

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

- [ ] **Step 2: Create `tsconfig.json`**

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

- [ ] **Step 3: Create `tsup.config.ts`**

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

- [ ] **Step 4: Create `vitest.config.ts`**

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

- [ ] **Step 5: Create `.gitignore`**

```
node_modules/
dist/
coverage/
*.tsbuildinfo
```

- [ ] **Step 6: Install dependencies**

Run: `npm install`
Expected: `node_modules/` created, `package-lock.json` generated, no errors.

- [ ] **Step 7: Verify TypeScript compiles (empty project)**

Create a minimal `src/index.ts` placeholder so `tsc` has something to check:

```typescript
// Entry point — implemented in Task 8
export {};
```

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json tsconfig.json tsup.config.ts vitest.config.ts .gitignore src/index.ts
git commit -m "chore: scaffold project with dependencies and config"
```

---

### Task 2: Logger (`src/utils/logger.ts`)

**Files:**
- Create: `src/utils/logger.ts`
- Create: `src/utils/logger.test.ts`

No dependencies on other project files. Build and test first.

- [ ] **Step 1: Write the failing test**

```typescript
// src/utils/logger.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('logger', () => {
  let stderrSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.resetModules();
    stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    stderrSpy.mockRestore();
    vi.unstubAllEnvs();
  });

  it('writes info messages to stderr', async () => {
    const { logger } = await import('./logger.js');
    logger.info('test message');
    expect(stderrSpy).toHaveBeenCalledOnce();
    const output = stderrSpy.mock.calls[0][0] as string;
    expect(output).toContain('[calendar-mcp]');
    expect(output).toContain('INFO');
    expect(output).toContain('test message');
    expect(output).toMatch(/\d{4}-\d{2}-\d{2}T/); // ISO timestamp
    expect(output).toEndWith('\n');
  });

  it('suppresses debug messages at default info level', async () => {
    const { logger } = await import('./logger.js');
    logger.debug('hidden message');
    expect(stderrSpy).not.toHaveBeenCalled();
  });

  it('writes error messages at any level', async () => {
    vi.stubEnv('LOG_LEVEL', 'error');
    const { logger } = await import('./logger.js');
    logger.error('error msg');
    expect(stderrSpy).toHaveBeenCalledOnce();
    logger.info('hidden');
    expect(stderrSpy).toHaveBeenCalledOnce(); // still 1
  });

  it('respects LOG_LEVEL=debug', async () => {
    vi.stubEnv('LOG_LEVEL', 'debug');
    const { logger } = await import('./logger.js');
    logger.debug('visible');
    expect(stderrSpy).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/logger.test.ts`
Expected: FAIL — module `./logger.js` not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/utils/logger.ts
type LogLevel = 'error' | 'warn' | 'info' | 'debug';

const LEVELS: Record<LogLevel, number> = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const currentLevel: LogLevel =
  (process.env.LOG_LEVEL as LogLevel) in LEVELS
    ? (process.env.LOG_LEVEL as LogLevel)
    : 'info';

function log(level: LogLevel, message: string): void {
  if (LEVELS[level] <= LEVELS[currentLevel]) {
    const timestamp = new Date().toISOString();
    process.stderr.write(
      `[calendar-mcp] ${timestamp} ${level.toUpperCase()} ${message}\n`,
    );
  }
}

export const logger = {
  error: (msg: string) => log('error', msg),
  warn: (msg: string) => log('warn', msg),
  info: (msg: string) => log('info', msg),
  debug: (msg: string) => log('debug', msg),
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/logger.test.ts`
Expected: All 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/logger.ts src/utils/logger.test.ts
git commit -m "feat: add stderr logger with configurable levels"
```

---

### Task 3: Error Handling (`src/utils/errors.ts`)

**Files:**
- Create: `src/utils/errors.ts`
- Create: `src/utils/errors.test.ts`

No dependencies on other project files.

- [ ] **Step 1: Write the failing test**

```typescript
// src/utils/errors.test.ts
import { describe, it, expect } from 'vitest';
import { toolError, categorizeError, safeToolHandler, ErrorCategory } from './errors.js';

describe('toolError', () => {
  it('returns isError with text content', () => {
    const result = toolError('something broke');
    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: 'something broke' }],
    });
  });
});

describe('categorizeError', () => {
  it('maps 401 to AUTH', () => {
    const error = Object.assign(new Error('Unauthorized'), {
      response: { status: 401 },
    });
    expect(categorizeError(error)).toBe(ErrorCategory.AUTH);
  });

  it('maps 403 to FORBIDDEN', () => {
    const error = Object.assign(new Error('Forbidden'), {
      response: { status: 403 },
    });
    expect(categorizeError(error)).toBe(ErrorCategory.FORBIDDEN);
  });

  it('maps 404 to NOT_FOUND', () => {
    const error = Object.assign(new Error('Not Found'), {
      response: { status: 404 },
    });
    expect(categorizeError(error)).toContain('not found');
  });

  it('maps 400 to BAD_REQUEST', () => {
    const error = Object.assign(new Error('Invalid date'), {
      response: { status: 400, data: { error: { message: 'Invalid date value' } } },
    });
    expect(categorizeError(error)).toContain('Bad request');
  });

  it('maps 429 to RATE_LIMIT', () => {
    const error = Object.assign(new Error('Too Many Requests'), {
      response: { status: 429 },
    });
    expect(categorizeError(error)).toBe(ErrorCategory.RATE_LIMIT);
  });

  it('maps ENOTFOUND to NETWORK', () => {
    const error = new Error('getaddrinfo ENOTFOUND googleapis.com');
    (error as any).code = 'ENOTFOUND';
    expect(categorizeError(error)).toBe(ErrorCategory.NETWORK);
  });

  it('maps ECONNREFUSED to NETWORK', () => {
    const error = new Error('connect ECONNREFUSED');
    (error as any).code = 'ECONNREFUSED';
    expect(categorizeError(error)).toBe(ErrorCategory.NETWORK);
  });

  it('sanitizes unknown errors (truncates to 200 chars)', () => {
    const longMessage = 'x'.repeat(300);
    const error = new Error(longMessage);
    const result = categorizeError(error);
    expect(result.length).toBeLessThanOrEqual(200);
  });

  it('strips env var patterns from unknown errors', () => {
    const error = new Error('Error with secret ya29.token-value-here in request');
    const result = categorizeError(error);
    expect(result).not.toContain('ya29.');
  });
});

describe('safeToolHandler', () => {
  it('returns the result on success', async () => {
    const result = await safeToolHandler(async () => ({
      content: [{ type: 'text' as const, text: 'ok' }],
    }));
    expect(result).toEqual({ content: [{ type: 'text', text: 'ok' }] });
  });

  it('catches errors and returns toolError', async () => {
    const result = await safeToolHandler(async () => {
      throw Object.assign(new Error('Forbidden'), {
        response: { status: 403 },
      });
    });
    expect(result).toHaveProperty('isError', true);
    expect((result as any).content[0].text).toBe(ErrorCategory.FORBIDDEN);
  });

  it('handles non-Error throws', async () => {
    const result = await safeToolHandler(async () => {
      throw 'string error';
    });
    expect(result).toHaveProperty('isError', true);
    expect((result as any).content[0].text).toBe('Unknown error');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/errors.test.ts`
Expected: FAIL — module `./errors.js` not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/utils/errors.ts
export const ErrorCategory = {
  AUTH: 'Authentication failed. Check your OAuth credentials.',
  FORBIDDEN: 'Insufficient permissions. Ensure the Calendar API is enabled and the correct scopes are granted.',
  RATE_LIMIT: 'Calendar API rate limit exceeded. Try again in a few seconds.',
  BAD_REQUEST: (detail: string) => `Bad request: ${detail}`,
  NOT_FOUND: (resource: string) => `${resource} not found.`,
  VALIDATION: (detail: string) => `Invalid parameter: ${detail}`,
  NETWORK: 'Failed to connect to Calendar API. Check your network.',
} as const;

export function toolError(message: string) {
  return {
    isError: true as const,
    content: [{ type: 'text' as const, text: message }],
  };
}

function sanitizeMessage(message: string): string {
  // Strip OAuth token patterns (ya29.*, 1//*, etc.)
  let sanitized = message.replace(/ya29\.[^\s]*/g, '[REDACTED]');
  sanitized = sanitized.replace(/1\/\/[^\s]*/g, '[REDACTED]');
  // Truncate to 200 chars
  if (sanitized.length > 200) {
    sanitized = sanitized.slice(0, 197) + '...';
  }
  return sanitized;
}

interface GaxiosErrorLike {
  response?: {
    status?: number;
    data?: { error?: { message?: string } };
  };
  code?: string;
}

export function categorizeError(error: Error): string {
  const gaxios = error as Error & GaxiosErrorLike;
  const status = gaxios.response?.status;

  if (status === 400) {
    const detail = gaxios.response?.data?.error?.message ?? error.message;
    return ErrorCategory.BAD_REQUEST(detail);
  }
  if (status === 401) return ErrorCategory.AUTH;
  if (status === 403) return ErrorCategory.FORBIDDEN;
  if (status === 404) return ErrorCategory.NOT_FOUND('Resource');
  if (status === 429) return ErrorCategory.RATE_LIMIT;

  if (gaxios.code === 'ENOTFOUND' || gaxios.code === 'ECONNREFUSED') {
    return ErrorCategory.NETWORK;
  }

  return sanitizeMessage(error.message);
}

export async function safeToolHandler<T>(
  fn: () => Promise<T>,
): Promise<T | ReturnType<typeof toolError>> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof Error) {
      return toolError(categorizeError(error));
    }
    return toolError('Unknown error');
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/errors.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/errors.ts src/utils/errors.test.ts
git commit -m "feat: add error handling with GaxiosError status categorization"
```

---

### Task 4: Date Utilities (`src/utils/date.ts`)

**Files:**
- Create: `src/utils/date.ts`
- Create: `src/utils/date.test.ts`

No dependencies on other project files.

- [ ] **Step 1: Write the failing test**

```typescript
// src/utils/date.test.ts
import { describe, it, expect } from 'vitest';
import { isAllDay, validateDateInput, buildEventDateTime, calculateAllDayEnd } from './date.js';

describe('isAllDay', () => {
  it('returns true for date-only strings', () => {
    expect(isAllDay('2026-03-20')).toBe(true);
  });

  it('returns false for datetime strings', () => {
    expect(isAllDay('2026-03-20T14:00:00-03:00')).toBe(false);
    expect(isAllDay('2026-03-20T14:00:00Z')).toBe(false);
  });
});

describe('validateDateInput', () => {
  it('accepts YYYY-MM-DD', () => {
    expect(() => validateDateInput('2026-03-20')).not.toThrow();
  });

  it('accepts ISO 8601 with timezone offset', () => {
    expect(() => validateDateInput('2026-03-20T14:00:00-03:00')).not.toThrow();
    expect(() => validateDateInput('2026-03-20T14:00:00+05:30')).not.toThrow();
  });

  it('accepts ISO 8601 with Z', () => {
    expect(() => validateDateInput('2026-03-20T14:00:00Z')).not.toThrow();
  });

  it('rejects datetime without timezone', () => {
    expect(() => validateDateInput('2026-03-20T14:00:00')).toThrow('Invalid date format');
  });

  it('rejects natural language', () => {
    expect(() => validateDateInput('next tuesday')).toThrow('Invalid date format');
    expect(() => validateDateInput('tomorrow')).toThrow('Invalid date format');
  });

  it('rejects locale formats', () => {
    expect(() => validateDateInput('20/03/2026')).toThrow('Invalid date format');
    expect(() => validateDateInput('March 20, 2026')).toThrow('Invalid date format');
  });

  it('includes the invalid value and expected format in the error', () => {
    expect(() => validateDateInput('bad')).toThrow("Invalid date format: 'bad'");
    expect(() => validateDateInput('bad')).toThrow('Expected ISO 8601');
  });
});

describe('buildEventDateTime', () => {
  it('builds all-day EventDateTime', () => {
    expect(buildEventDateTime('2026-03-20')).toEqual({ date: '2026-03-20' });
  });

  it('builds timed EventDateTime with offset', () => {
    expect(buildEventDateTime('2026-03-20T14:00:00-03:00')).toEqual({
      dateTime: '2026-03-20T14:00:00-03:00',
    });
  });

  it('builds timed EventDateTime with Z', () => {
    expect(buildEventDateTime('2026-03-20T14:00:00Z')).toEqual({
      dateTime: '2026-03-20T14:00:00Z',
    });
  });
});

describe('calculateAllDayEnd', () => {
  it('adds one day for exclusive end', () => {
    expect(calculateAllDayEnd('2026-03-20')).toBe('2026-03-21');
  });

  it('handles month boundary', () => {
    expect(calculateAllDayEnd('2026-03-31')).toBe('2026-04-01');
  });

  it('handles year boundary', () => {
    expect(calculateAllDayEnd('2026-12-31')).toBe('2027-01-01');
  });

  it('handles leap year', () => {
    expect(calculateAllDayEnd('2028-02-28')).toBe('2028-02-29');
    expect(calculateAllDayEnd('2028-02-29')).toBe('2028-03-01');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/date.test.ts`
Expected: FAIL — module `./date.js` not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/utils/date.ts

// Matches YYYY-MM-DD (all-day)
const ALL_DAY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Matches YYYY-MM-DDTHH:MM:SS (optional fractional seconds) followed by timezone (Z or ±HH:MM)
const TIMED_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}:\d{2}|Z)$/;

export interface EventDateTime {
  date?: string;
  dateTime?: string;
}

export function isAllDay(value: string): boolean {
  return !value.includes('T');
}

export function validateDateInput(value: string): void {
  if (ALL_DAY_REGEX.test(value) || TIMED_REGEX.test(value)) {
    return;
  }
  throw new Error(
    `Invalid date format: '${value}'. Expected ISO 8601: '2026-03-20' (all-day) or '2026-03-20T14:00:00-03:00' (timed).`,
  );
}

export function buildEventDateTime(value: string): EventDateTime {
  if (isAllDay(value)) {
    return { date: value };
  }
  return { dateTime: value };
}

export function calculateAllDayEnd(startDate: string): string {
  const date = new Date(startDate + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().split('T')[0];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/date.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/date.ts src/utils/date.test.ts
git commit -m "feat: add date utilities with ISO 8601 validation and all-day support"
```

---

### Task 5: Format Utilities (`src/utils/format.ts`)

**Files:**
- Create: `src/utils/format.ts`
- Create: `src/utils/format.test.ts`

No dependencies on other project files.

- [ ] **Step 1: Write the failing test**

```typescript
// src/utils/format.test.ts
import { describe, it, expect } from 'vitest';
import { formatEvent, formatEventDetail, formatCalendar, formatFreeBusy } from './format.js';
import type { calendar_v3 } from 'googleapis';

const mockEvent: calendar_v3.Schema$Event = {
  id: 'event123',
  summary: 'Team Standup',
  start: { dateTime: '2026-03-20T09:00:00-03:00' },
  end: { dateTime: '2026-03-20T09:30:00-03:00' },
  location: 'Room A',
  description: 'Daily standup meeting',
  attendees: [
    { email: 'a@test.com', responseStatus: 'accepted' },
    { email: 'b@test.com', responseStatus: 'needsAction' },
  ],
  status: 'confirmed',
  hangoutLink: 'https://meet.google.com/abc',
};

describe('formatEvent', () => {
  it('extracts compact fields', () => {
    const result = formatEvent(mockEvent);
    expect(result).toEqual({
      id: 'event123',
      summary: 'Team Standup',
      start: '2026-03-20T09:00:00-03:00',
      end: '2026-03-20T09:30:00-03:00',
      location: 'Room A',
      description: 'Daily standup meeting',
      attendeesCount: 2,
      status: 'confirmed',
      hangoutLink: 'https://meet.google.com/abc',
    });
  });

  it('truncates long descriptions to 200 chars', () => {
    const longEvent = { ...mockEvent, description: 'x'.repeat(250) };
    const result = formatEvent(longEvent);
    expect(result.description.length).toBeLessThanOrEqual(203); // 200 + '...'
  });

  it('handles all-day events', () => {
    const allDay = { ...mockEvent, start: { date: '2026-03-20' }, end: { date: '2026-03-21' } };
    const result = formatEvent(allDay);
    expect(result.start).toBe('2026-03-20');
    expect(result.end).toBe('2026-03-21');
  });

  it('handles missing optional fields', () => {
    const minimal: calendar_v3.Schema$Event = {
      id: 'min1',
      summary: 'Minimal',
      start: { dateTime: '2026-03-20T10:00:00Z' },
      end: { dateTime: '2026-03-20T11:00:00Z' },
    };
    const result = formatEvent(minimal);
    expect(result.location).toBeNull();
    expect(result.description).toBeNull();
    expect(result.attendeesCount).toBe(0);
    expect(result.hangoutLink).toBeNull();
  });
});

describe('formatEventDetail', () => {
  it('includes attendees with RSVP status', () => {
    const result = formatEventDetail(mockEvent);
    expect(result.attendees).toEqual([
      { email: 'a@test.com', responseStatus: 'accepted' },
      { email: 'b@test.com', responseStatus: 'needsAction' },
    ]);
  });

  it('includes full description (not truncated)', () => {
    const longEvent = { ...mockEvent, description: 'x'.repeat(500) };
    const result = formatEventDetail(longEvent);
    expect(result.description).toBe('x'.repeat(500));
  });
});

describe('formatCalendar', () => {
  it('extracts calendar fields', () => {
    const cal: calendar_v3.Schema$CalendarListEntry = {
      id: 'cal1',
      summary: 'Work',
      primary: true,
      timeZone: 'America/Sao_Paulo',
      backgroundColor: '#4285f4',
    };
    const result = formatCalendar(cal);
    expect(result).toEqual({
      id: 'cal1',
      summary: 'Work',
      primary: true,
      timeZone: 'America/Sao_Paulo',
      backgroundColor: '#4285f4',
    });
  });
});

describe('formatFreeBusy', () => {
  it('extracts busy blocks per calendar', () => {
    const data: calendar_v3.Schema$FreeBusyResponse = {
      calendars: {
        'cal1': {
          busy: [
            { start: '2026-03-20T09:00:00Z', end: '2026-03-20T10:00:00Z' },
          ],
        },
        'cal2': { busy: [] },
      },
    };
    const result = formatFreeBusy(data);
    expect(result).toEqual({
      calendars: {
        'cal1': {
          busy: [{ start: '2026-03-20T09:00:00Z', end: '2026-03-20T10:00:00Z' }],
        },
        'cal2': {
          busy: [],
        },
      },
    });
  });

  it('includes calendars with no busy blocks (empty array)', () => {
    const data: calendar_v3.Schema$FreeBusyResponse = {
      calendars: { 'free-cal': { busy: [] } },
    };
    const result = formatFreeBusy(data);
    expect(result.calendars['free-cal'].busy).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/format.test.ts`
Expected: FAIL — module `./format.js` not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/utils/format.ts
import type { calendar_v3 } from 'googleapis';

export interface FormattedEvent {
  id: string | null;
  summary: string | null;
  start: string | null;
  end: string | null;
  location: string | null;
  description: string | null;
  attendeesCount: number;
  status: string | null;
  hangoutLink: string | null;
}

export interface FormattedEventDetail extends Omit<FormattedEvent, 'description' | 'attendeesCount'> {
  description: string | null;
  attendees: Array<{ email: string; responseStatus: string }>;
  recurrence: string[] | null;
  reminders: calendar_v3.Schema$Event['reminders'] | null;
}

export interface FormattedCalendar {
  id: string | null;
  summary: string | null;
  primary: boolean;
  timeZone: string | null;
  backgroundColor: string | null;
}

export interface FormattedFreeBusy {
  calendars: Record<string, {
    busy: Array<{ start: string | null; end: string | null }>;
  }>;
}

function extractTime(dt: calendar_v3.Schema$EventDateTime | undefined): string | null {
  if (!dt) return null;
  return dt.dateTime ?? dt.date ?? null;
}

function truncate(text: string | null | undefined, max: number): string | null {
  if (!text) return null;
  if (text.length <= max) return text;
  return text.slice(0, max) + '...';
}

export function formatEvent(event: calendar_v3.Schema$Event): FormattedEvent {
  return {
    id: event.id ?? null,
    summary: event.summary ?? null,
    start: extractTime(event.start),
    end: extractTime(event.end),
    location: event.location ?? null,
    description: truncate(event.description, 200),
    attendeesCount: event.attendees?.length ?? 0,
    status: event.status ?? null,
    hangoutLink: event.hangoutLink ?? null,
  };
}

export function formatEventDetail(event: calendar_v3.Schema$Event): FormattedEventDetail {
  return {
    id: event.id ?? null,
    summary: event.summary ?? null,
    start: extractTime(event.start),
    end: extractTime(event.end),
    location: event.location ?? null,
    description: event.description ?? null,
    attendees: (event.attendees ?? []).map((a) => ({
      email: a.email ?? '',
      responseStatus: a.responseStatus ?? 'needsAction',
    })),
    recurrence: event.recurrence ?? null,
    reminders: event.reminders ?? null,
    status: event.status ?? null,
    hangoutLink: event.hangoutLink ?? null,
  };
}

export function formatCalendar(cal: calendar_v3.Schema$CalendarListEntry): FormattedCalendar {
  return {
    id: cal.id ?? null,
    summary: cal.summary ?? null,
    primary: cal.primary ?? false,
    timeZone: cal.timeZone ?? null,
    backgroundColor: cal.backgroundColor ?? null,
  };
}

export function formatFreeBusy(data: calendar_v3.Schema$FreeBusyResponse): FormattedFreeBusy {
  const calendars: FormattedFreeBusy['calendars'] = {};
  for (const [calId, calData] of Object.entries(data.calendars ?? {})) {
    calendars[calId] = {
      busy: (calData.busy ?? []).map((block) => ({
        start: block.start ?? null,
        end: block.end ?? null,
      })),
    };
  }
  return { calendars };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/format.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/format.ts src/utils/format.test.ts
git commit -m "feat: add event/calendar/freebusy formatting utilities"
```

---

### Task 6: Environment Validation (`src/auth/env.ts`)

**Files:**
- Create: `src/auth/env.ts`
- Create: `src/auth/env.test.ts`

No dependencies on other project files.

- [ ] **Step 1: Write the failing test**

```typescript
// src/auth/env.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';

describe('validateEnv', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns credentials when all vars are set', async () => {
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_ID', 'test-id');
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_SECRET', 'test-secret');
    vi.stubEnv('GOOGLE_CALENDAR_REFRESH_TOKEN', 'test-token');

    const { validateEnv } = await import('./env.js');
    const creds = validateEnv();
    expect(creds).toEqual({
      clientId: 'test-id',
      clientSecret: 'test-secret',
      refreshToken: 'test-token',
    });
  });

  it('throws EnvValidationError listing ALL missing vars', async () => {
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_ID', '');
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_SECRET', '');
    vi.stubEnv('GOOGLE_CALENDAR_REFRESH_TOKEN', '');
    // Clear them entirely
    delete process.env.GOOGLE_CALENDAR_CLIENT_ID;
    delete process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
    delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN;

    const { validateEnv, EnvValidationError } = await import('./env.js');
    try {
      validateEnv();
      expect.fail('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      expect((error as any).missing).toEqual([
        'GOOGLE_CALENDAR_CLIENT_ID',
        'GOOGLE_CALENDAR_CLIENT_SECRET',
        'GOOGLE_CALENDAR_REFRESH_TOKEN',
      ]);
      expect((error as Error).message).toContain('GOOGLE_CALENDAR_CLIENT_ID');
      expect((error as Error).message).toContain('GOOGLE_CALENDAR_REFRESH_TOKEN');
    }
  });

  it('lists only the missing vars (not all)', async () => {
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_ID', 'present');
    delete process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
    delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN;

    const { validateEnv, EnvValidationError } = await import('./env.js');
    try {
      validateEnv();
      expect.fail('should have thrown');
    } catch (error) {
      expect((error as any).missing).toEqual([
        'GOOGLE_CALENDAR_CLIENT_SECRET',
        'GOOGLE_CALENDAR_REFRESH_TOKEN',
      ]);
      expect((error as any).missing).not.toContain('GOOGLE_CALENDAR_CLIENT_ID');
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/auth/env.test.ts`
Expected: FAIL — module `./env.js` not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/auth/env.ts
export interface CalendarCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

const REQUIRED_VARS = [
  'GOOGLE_CALENDAR_CLIENT_ID',
  'GOOGLE_CALENDAR_CLIENT_SECRET',
  'GOOGLE_CALENDAR_REFRESH_TOKEN',
] as const;

export class EnvValidationError extends Error {
  constructor(public readonly missing: string[]) {
    const varList = missing.map((v) => `  - ${v}`).join('\n');
    super(
      `Missing required environment variables:\n${varList}\n\nSet these variables and restart.`,
    );
    this.name = 'EnvValidationError';
  }
}

export function validateEnv(): CalendarCredentials {
  const missing = REQUIRED_VARS.filter((v) => !process.env[v]);

  if (missing.length > 0) {
    throw new EnvValidationError([...missing]);
  }

  return {
    clientId: process.env.GOOGLE_CALENDAR_CLIENT_ID!,
    clientSecret: process.env.GOOGLE_CALENDAR_CLIENT_SECRET!,
    refreshToken: process.env.GOOGLE_CALENDAR_REFRESH_TOKEN!,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/auth/env.test.ts`
Expected: All 3 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/auth/env.ts src/auth/env.test.ts
git commit -m "feat: add env var validation with multi-var error reporting"
```

---

### Task 7: OAuth2 Client + Credential Validation (`src/auth/client.ts`)

**Files:**
- Create: `src/auth/client.ts`
- Create: `src/auth/client.test.ts`

Dependencies: `src/utils/logger.ts` (Task 2).

- [ ] **Step 1: Write the failing test**

```typescript
// src/auth/client.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock googleapis before importing client
vi.mock('googleapis', () => {
  const mockCalendarList = {
    list: vi.fn(),
  };
  const mockCalendar = {
    calendarList: mockCalendarList,
  };
  return {
    google: {
      calendar: vi.fn(() => mockCalendar),
    },
    _mockCalendarList: mockCalendarList,
  };
});

vi.mock('google-auth-library', () => {
  const mockAuth = {
    setCredentials: vi.fn(),
    refreshAccessToken: vi.fn(),
    on: vi.fn(),
  };
  return {
    OAuth2Client: vi.fn(() => mockAuth),
    _mockAuth: mockAuth,
  };
});

import { createCalendarClient, validateCredentials, CredentialValidationError } from './client.js';
import type { CalendarCredentials } from './env.js';

const creds: CalendarCredentials = {
  clientId: 'test-id',
  clientSecret: 'test-secret',
  refreshToken: 'test-token',
};

describe('createCalendarClient', () => {
  it('returns calendar and auth objects', () => {
    const client = createCalendarClient(creds);
    expect(client).toHaveProperty('calendar');
    expect(client).toHaveProperty('auth');
  });

  it('sets refresh token on the auth client', async () => {
    const { OAuth2Client } = await import('google-auth-library');
    createCalendarClient(creds);
    const mockInstance = (OAuth2Client as any).mock.results[0].value;
    expect(mockInstance.setCredentials).toHaveBeenCalledWith({
      refresh_token: 'test-token',
    });
  });

  it('wraps refreshAccessToken with mutex', async () => {
    const client = createCalendarClient(creds);
    // The original refreshAccessToken should have been replaced
    // by the mutex wrapper. We can verify it's a different function.
    const { _mockAuth } = await import('google-auth-library') as any;
    expect(client.auth.refreshAccessToken).not.toBe(_mockAuth.refreshAccessToken);
  });
});

describe('validateCredentials', () => {
  it('returns email on successful validation', async () => {
    const { _mockCalendarList } = await import('googleapis') as any;
    _mockCalendarList.list.mockResolvedValueOnce({
      data: {
        items: [{ id: 'primary', summary: 'user@gmail.com', primary: true }],
      },
    });

    const client = createCalendarClient(creds);
    const email = await validateCredentials(client.calendar);
    expect(email).toBe('user@gmail.com');
  });

  it('throws CredentialValidationError with generic message on failure', async () => {
    const { _mockCalendarList } = await import('googleapis') as any;
    _mockCalendarList.list.mockRejectedValueOnce(new Error('secret-token-value'));

    const client = createCalendarClient(creds);
    try {
      await validateCredentials(client.calendar);
      expect.fail('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(CredentialValidationError);
      expect((error as Error).message).toContain('Failed to validate Google Calendar credentials');
      // Must NOT contain the original error message (AUTH-04)
      expect((error as Error).message).not.toContain('secret-token-value');
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/auth/client.test.ts`
Expected: FAIL — module `./client.js` not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/auth/client.ts
import { OAuth2Client } from 'google-auth-library';
import { google, calendar_v3 } from 'googleapis';
import { Mutex } from 'async-mutex';
import { logger } from '../utils/logger.js';
import type { CalendarCredentials } from './env.js';

export interface CalendarClient {
  calendar: calendar_v3.Calendar;
  auth: OAuth2Client;
}

const refreshMutex = new Mutex();

export function createCalendarClient(credentials: CalendarCredentials): CalendarClient {
  const auth = new OAuth2Client(credentials.clientId, credentials.clientSecret);
  auth.setCredentials({ refresh_token: credentials.refreshToken });

  const originalRefresh = auth.refreshAccessToken.bind(auth);
  auth.refreshAccessToken = () =>
    refreshMutex.runExclusive(() => originalRefresh());

  auth.on('tokens', () => {
    logger.debug('Access token refreshed');
  });

  const calendar = google.calendar({ version: 'v3', auth });

  return { calendar, auth };
}

export class CredentialValidationError extends Error {
  constructor() {
    super(
      'Failed to validate Google Calendar credentials. ' +
      'Check that your OAuth2 credentials are correct and the Calendar API is enabled in your Google Cloud project.',
    );
    this.name = 'CredentialValidationError';
  }
}

export async function validateCredentials(
  calendar: calendar_v3.Calendar,
): Promise<string> {
  try {
    const response = await calendar.calendarList.list({ maxResults: 1 });
    const primary = response.data.items?.find((c) => c.primary);
    const email = primary?.summary ?? primary?.id ?? 'unknown';
    logger.info(`Authenticated as ${email}`);
    return email;
  } catch {
    throw new CredentialValidationError();
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/auth/client.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/auth/client.ts src/auth/client.test.ts
git commit -m "feat: add OAuth2 client with mutex-protected token refresh"
```

---

### Task 8: Server + Register Skeleton + Entry Point

**Files:**
- Create: `src/tools/register.ts`
- Create: `src/server.ts`
- Modify: `src/index.ts` (replace placeholder from Task 1)

Dependencies: Tasks 2, 3, 6, 7.

- [ ] **Step 1: Create `src/tools/register.ts`**

```typescript
// src/tools/register.ts
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';

export function registerTools(
  _server: McpServer,
  _calendar: calendar_v3.Calendar,
): void {
  // Tools registered in Phase 2 (read) and Phase 3 (write)
}
```

- [ ] **Step 2: Create `src/server.ts`**

```typescript
// src/server.ts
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
```

- [ ] **Step 3: Implement `src/index.ts`**

Replace the placeholder with the full entry point:

```typescript
// src/index.ts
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
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 5: Verify build produces bundle**

Run: `npm run build`
Expected: `dist/index.js` created with shebang `#!/usr/bin/env node` at the top.

- [ ] **Step 6: Run all tests**

Run: `npm test`
Expected: All tests from Tasks 2-7 PASS.

- [ ] **Step 7: Commit**

```bash
git add src/tools/register.ts src/server.ts src/index.ts
git commit -m "feat: add server, tool registration skeleton, and entry point with shutdown handler"
```

---

### Task 9: Integration Verification

**Files:**
- No new files — verify the full system works end-to-end.

- [ ] **Step 1: Verify missing env vars exit with code 1**

Run: `node dist/index.js 2>&1; echo "exit: $?"`
Expected: stderr output contains `"Missing required environment variables"` listing all 3 vars. Exit code: `1`.

- [ ] **Step 2: Verify build output has no stdout pollution**

Run: `node dist/index.js 2>/dev/null`
Expected: No output on stdout (empty). The process exits with code 1 (env vars missing), but nothing goes to stdout.

- [ ] **Step 3: Run full test suite with coverage**

Run: `npm run test:coverage`
Expected: All tests pass. Coverage report shows results for all `src/` files.

- [ ] **Step 4: Final commit (if any adjustments were needed)**

```bash
git add -A
git commit -m "test: verify integration and coverage"
```

---

## Task Dependency Graph

```
Task 1 (scaffold)
  ├── Task 2 (logger)       ─── no deps on other tasks
  ├── Task 3 (errors)       ─── no deps on other tasks
  ├── Task 4 (date)         ─── no deps on other tasks
  ├── Task 5 (format)       ─── no deps on other tasks
  └── Task 6 (env)          ─── no deps on other tasks
          │
          ▼
      Task 7 (client)       ─── depends on Task 2 (logger)
          │
          ▼
      Task 8 (server+index) ─── depends on Tasks 2,3,6,7
          │
          ▼
      Task 9 (integration)  ─── depends on all above
```

**Parallelizable:** Tasks 2, 3, 4, 5, 6 can all run in parallel after Task 1.

---

## Success Criteria Verification

| Criteria | Verified In |
|----------|-------------|
| Missing env → exit 1 + descriptive message | Task 9, Step 1 |
| Valid credentials → startup on stderr, no stdout | Task 9, Step 2 |
| Tool errors → MCP error response (no crash) | Task 3 (safeToolHandler tests) |
| All-day end date = start + 1 day | Task 4 (calculateAllDayEnd tests) |
| No concurrent token refresh races | Task 7 (mutex wrap test) |
