# Phase 2: Read Tools — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement 5 read-only Calendar tools so AI agents can list calendars, browse events, get event details, search events, and check availability.

**Architecture:** One file per tool in `src/tools/`, registered via `register.ts`. Each handler wrapped in `safeToolHandler`. Responses formatted via `format.ts` helpers. Pagination via `buildPagination` (snake_case, matching Gmail). All params use snake_case mapped to camelCase Google API internally.

**Tech Stack:** TypeScript, `googleapis` calendar_v3, `zod` for schema validation, `@modelcontextprotocol/sdk` McpServer

**Spec:** `.planning/phases/02-read-tools/BRAINSTORM.md`
**Context:** `.planning/phases/02-read-tools/02-CONTEXT.md`
**Reference:** `~/Projects/mcp-server-gmail/src/tools/` (Gmail tool patterns)

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `src/utils/format.ts` | Modify | Add `accessRole` to FormattedCalendar, add `buildPagination()` |
| `src/utils/format.test.ts` | Modify | Add tests for accessRole and buildPagination |
| `src/tools/list-calendars.ts` | Create | `calendar_list_calendars` tool |
| `src/tools/list-calendars.test.ts` | Create | Tests for list-calendars |
| `src/tools/list-events.ts` | Create | `calendar_list_events` tool with pagination |
| `src/tools/list-events.test.ts` | Create | Tests for list-events |
| `src/tools/get-event.ts` | Create | `calendar_get_event` tool |
| `src/tools/get-event.test.ts` | Create | Tests for get-event |
| `src/tools/search-events.ts` | Create | `calendar_search_events` tool with pagination |
| `src/tools/search-events.test.ts` | Create | Tests for search-events |
| `src/tools/get-freebusy.ts` | Create | `calendar_get_freebusy` tool |
| `src/tools/get-freebusy.test.ts` | Create | Tests for get-freebusy |
| `src/tools/register.ts` | Modify | Import and register all 5 tools |

---

### Task 1: Update format.ts (accessRole + buildPagination)

**Files:**
- Modify: `src/utils/format.ts`
- Modify: `src/utils/format.test.ts`

- [ ] **Step 1: Write failing tests for accessRole and buildPagination**

Add to `src/utils/format.test.ts`:

```typescript
// Add to existing imports:
import { formatEvent, formatEventDetail, formatCalendar, formatFreeBusy, buildPagination } from './format.js';

// Add inside the existing describe('formatCalendar') block, after the existing test:
  it('includes accessRole', () => {
    const cal: calendar_v3.Schema$CalendarListEntry = {
      id: 'cal1', summary: 'Work', primary: true,
      timeZone: 'America/Sao_Paulo', backgroundColor: '#4285f4',
      accessRole: 'owner',
    };
    expect(formatCalendar(cal)).toEqual({
      id: 'cal1', summary: 'Work', primary: true,
      timeZone: 'America/Sao_Paulo', backgroundColor: '#4285f4',
      accessRole: 'owner',
    });
  });

  it('defaults accessRole to null when missing', () => {
    const cal: calendar_v3.Schema$CalendarListEntry = {
      id: 'cal2', summary: 'Shared',
    };
    expect(formatCalendar(cal).accessRole).toBeNull();
  });

// Add new describe block:
describe('buildPagination', () => {
  it('returns token and has_more when nextPageToken exists', () => {
    expect(buildPagination('abc123')).toEqual({
      next_page_token: 'abc123',
      has_more: true,
    });
  });

  it('returns null token and false has_more when no token', () => {
    expect(buildPagination(null)).toEqual({
      next_page_token: null,
      has_more: false,
    });
  });

  it('handles undefined', () => {
    expect(buildPagination(undefined)).toEqual({
      next_page_token: null,
      has_more: false,
    });
  });

  it('handles no argument', () => {
    expect(buildPagination()).toEqual({
      next_page_token: null,
      has_more: false,
    });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/utils/format.test.ts`
Expected: FAIL — `buildPagination` not exported, `accessRole` missing from expected output.

- [ ] **Step 3: Update format.ts implementation**

Add `accessRole` to `FormattedCalendar` interface:
```typescript
export interface FormattedCalendar {
  id: string | null; summary: string | null; primary: boolean;
  timeZone: string | null; backgroundColor: string | null;
  accessRole: string | null;
}
```

Update `formatCalendar()` to include accessRole:
```typescript
export function formatCalendar(cal: calendar_v3.Schema$CalendarListEntry): FormattedCalendar {
  return {
    id: cal.id ?? null, summary: cal.summary ?? null, primary: cal.primary ?? false,
    timeZone: cal.timeZone ?? null, backgroundColor: cal.backgroundColor ?? null,
    accessRole: cal.accessRole ?? null,
  };
}
```

Add `buildPagination()`:
```typescript
export function buildPagination(nextPageToken?: string | null): {
  next_page_token: string | null;
  has_more: boolean;
} {
  return {
    next_page_token: nextPageToken ?? null,
    has_more: !!nextPageToken,
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/utils/format.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Update existing formatCalendar test**

The existing test in `formatCalendar` block expects no `accessRole` field. Update it to include `accessRole: null`:

```typescript
// Update the existing test assertion in describe('formatCalendar'):
    expect(formatCalendar(cal)).toEqual({
      id: 'cal1', summary: 'Work', primary: true,
      timeZone: 'America/Sao_Paulo', backgroundColor: '#4285f4',
      accessRole: null,
    });
```

- [ ] **Step 6: Run all tests to verify**

Run: `npx vitest run src/utils/format.test.ts`
Expected: All tests PASS (including the updated existing test).

- [ ] **Step 7: Commit**

```bash
git add src/utils/format.ts src/utils/format.test.ts
git commit -m "feat: add accessRole to formatCalendar and buildPagination helper"
```

---

### Task 2: list-calendars tool

**Files:**
- Create: `src/tools/list-calendars.ts`
- Create: `src/tools/list-calendars.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/tools/list-calendars.test.ts
import { describe, it, expect, vi } from 'vitest';

const mockCalendarList = { list: vi.fn() };
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ calendarList: mockCalendarList })) },
}));

import { registerListCalendars } from './list-calendars.js';

function createMockServer() {
  const handlers = new Map<string, Function>();
  return {
    tool: vi.fn((name: string, _desc: string, _schema: any, handler: Function) => {
      handlers.set(name, handler);
    }),
    call: (name: string, params: any) => handlers.get(name)!(params),
  };
}

describe('calendar_list_calendars', () => {
  it('registers the tool', () => {
    const server = createMockServer();
    const { google } = require('googleapis');
    const calendar = google.calendar({ version: 'v3' });
    registerListCalendars(server as any, calendar);
    expect(server.tool).toHaveBeenCalledWith(
      'calendar_list_calendars',
      expect.any(String),
      expect.any(Object),
      expect.any(Function),
    );
  });

  it('returns formatted calendars with accessRole', async () => {
    mockCalendarList.list.mockResolvedValueOnce({
      data: {
        items: [
          { id: 'primary@gmail.com', summary: 'Main', primary: true, timeZone: 'America/Sao_Paulo', backgroundColor: '#4285f4', accessRole: 'owner' },
          { id: 'shared@group.calendar.google.com', summary: 'Team', primary: false, timeZone: 'UTC', backgroundColor: '#ff0000', accessRole: 'reader' },
        ],
      },
    });

    const server = createMockServer();
    const { google } = require('googleapis');
    const calendar = google.calendar({ version: 'v3' });
    registerListCalendars(server as any, calendar);

    const result = await server.call('calendar_list_calendars', {});
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.calendars).toHaveLength(2);
    expect(parsed.calendars[0]).toEqual({
      id: 'primary@gmail.com', summary: 'Main', primary: true,
      timeZone: 'America/Sao_Paulo', backgroundColor: '#4285f4', accessRole: 'owner',
    });
    expect(parsed.calendars[1].accessRole).toBe('reader');
  });

  it('returns empty array when no calendars', async () => {
    mockCalendarList.list.mockResolvedValueOnce({ data: { items: [] } });

    const server = createMockServer();
    const { google } = require('googleapis');
    const calendar = google.calendar({ version: 'v3' });
    registerListCalendars(server as any, calendar);

    const result = await server.call('calendar_list_calendars', {});
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.calendars).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/tools/list-calendars.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/tools/list-calendars.ts
import { z } from 'zod';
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/tools/list-calendars.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/list-calendars.ts src/tools/list-calendars.test.ts
git commit -m "feat: add calendar_list_calendars tool"
```

---

### Task 3: list-events tool

**Files:**
- Create: `src/tools/list-events.ts`
- Create: `src/tools/list-events.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/tools/list-events.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockEvents = { list: vi.fn() };
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: mockEvents })) },
}));

import { registerListEvents } from './list-events.js';

function createMockServer() {
  const handlers = new Map<string, Function>();
  return {
    tool: vi.fn((name: string, _desc: string, _schema: any, handler: Function) => {
      handlers.set(name, handler);
    }),
    call: (name: string, params: any) => handlers.get(name)!(params),
  };
}

describe('calendar_list_events', () => {
  beforeEach(() => { mockEvents.list.mockReset(); });

  it('calls events.list with correct defaults', async () => {
    mockEvents.list.mockResolvedValueOnce({ data: { items: [] } });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerListEvents(server as any, google.calendar({ version: 'v3' }));
    // Pass explicit defaults since mock bypasses Zod validation
    await server.call('calendar_list_events', {
      calendar_id: 'primary',
      max_results: 10,
    });

    expect(mockEvents.list).toHaveBeenCalledWith(
      expect.objectContaining({
        calendarId: 'primary',
        singleEvents: true,
        orderBy: 'startTime',
        maxResults: 10,
      }),
    );
    // timeMin/timeMax should be auto-computed when not provided
    const callArgs = mockEvents.list.mock.calls[0][0];
    expect(callArgs.timeMin).toBeDefined();
    expect(callArgs.timeMax).toBeDefined();
  });

  it('returns formatted events with pagination', async () => {
    mockEvents.list.mockResolvedValueOnce({
      data: {
        items: [{
          id: 'e1', summary: 'Meeting',
          start: { dateTime: '2026-03-20T10:00:00Z' },
          end: { dateTime: '2026-03-20T11:00:00Z' },
          status: 'confirmed',
        }],
        nextPageToken: 'page2',
      },
    });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerListEvents(server as any, google.calendar({ version: 'v3' }));
    const result = await server.call('calendar_list_events', {
      calendar_id: 'primary', max_results: 10,
    });
    const parsed = JSON.parse(result.content[0].text);

    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0].id).toBe('e1');
    expect(parsed.next_page_token).toBe('page2');
    expect(parsed.has_more).toBe(true);
  });

  it('passes custom params to API', async () => {
    mockEvents.list.mockResolvedValueOnce({ data: { items: [] } });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerListEvents(server as any, google.calendar({ version: 'v3' }));
    await server.call('calendar_list_events', {
      calendar_id: 'work@group.calendar.google.com',
      time_min: '2026-04-01T00:00:00Z',
      time_max: '2026-04-30T23:59:59Z',
      max_results: 50,
      page_token: 'token123',
    });

    expect(mockEvents.list).toHaveBeenCalledWith({
      calendarId: 'work@group.calendar.google.com',
      timeMin: '2026-04-01T00:00:00Z',
      timeMax: '2026-04-30T23:59:59Z',
      maxResults: 50,
      singleEvents: true,
      orderBy: 'startTime',
      pageToken: 'token123',
    });
  });

  it('returns empty events with no pagination when no results', async () => {
    mockEvents.list.mockResolvedValueOnce({ data: { items: [] } });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerListEvents(server as any, google.calendar({ version: 'v3' }));
    const result = await server.call('calendar_list_events', {
      calendar_id: 'primary', max_results: 10,
    });
    const parsed = JSON.parse(result.content[0].text);

    expect(parsed.events).toEqual([]);
    expect(parsed.next_page_token).toBeNull();
    expect(parsed.has_more).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/tools/list-events.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/tools/list-events.ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/tools/list-events.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/list-events.ts src/tools/list-events.test.ts
git commit -m "feat: add calendar_list_events tool with pagination"
```

---

### Task 4: get-event tool

**Files:**
- Create: `src/tools/get-event.ts`
- Create: `src/tools/get-event.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/tools/get-event.test.ts
import { describe, it, expect, vi } from 'vitest';

const mockEvents = { get: vi.fn() };
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: mockEvents })) },
}));

import { registerGetEvent } from './get-event.js';

function createMockServer() {
  const handlers = new Map<string, Function>();
  return {
    tool: vi.fn((name: string, _desc: string, _schema: any, handler: Function) => {
      handlers.set(name, handler);
    }),
    call: (name: string, params: any) => handlers.get(name)!(params),
  };
}

describe('calendar_get_event', () => {
  it('returns full event detail', async () => {
    mockEvents.get.mockResolvedValueOnce({
      data: {
        id: 'e1', summary: 'Team Standup',
        start: { dateTime: '2026-03-20T09:00:00-03:00' },
        end: { dateTime: '2026-03-20T09:30:00-03:00' },
        location: 'Room A', description: 'Daily standup',
        attendees: [
          { email: 'a@test.com', responseStatus: 'accepted' },
        ],
        recurrence: ['RRULE:FREQ=DAILY'],
        reminders: { useDefault: true },
        status: 'confirmed', hangoutLink: 'https://meet.google.com/abc',
      },
    });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerGetEvent(server as any, google.calendar({ version: 'v3' }));
    const result = await server.call('calendar_get_event', { event_id: 'e1' });
    const parsed = JSON.parse(result.content[0].text);

    expect(parsed.id).toBe('e1');
    expect(parsed.description).toBe('Daily standup');
    expect(parsed.attendees).toEqual([{ email: 'a@test.com', responseStatus: 'accepted' }]);
    expect(parsed.recurrence).toEqual(['RRULE:FREQ=DAILY']);
  });

  it('uses primary calendar by default', async () => {
    mockEvents.get.mockResolvedValueOnce({
      data: { id: 'e1', summary: 'Test', start: { dateTime: '2026-03-20T10:00:00Z' }, end: { dateTime: '2026-03-20T11:00:00Z' } },
    });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerGetEvent(server as any, google.calendar({ version: 'v3' }));
    await server.call('calendar_get_event', { event_id: 'e1' });

    expect(mockEvents.get).toHaveBeenCalledWith({
      calendarId: 'primary',
      eventId: 'e1',
    });
  });

  it('passes custom calendar_id', async () => {
    mockEvents.get.mockResolvedValueOnce({
      data: { id: 'e1', summary: 'Test', start: { dateTime: '2026-03-20T10:00:00Z' }, end: { dateTime: '2026-03-20T11:00:00Z' } },
    });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerGetEvent(server as any, google.calendar({ version: 'v3' }));
    await server.call('calendar_get_event', { event_id: 'e1', calendar_id: 'work@group.calendar.google.com' });

    expect(mockEvents.get).toHaveBeenCalledWith({
      calendarId: 'work@group.calendar.google.com',
      eventId: 'e1',
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/tools/get-event.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/tools/get-event.ts
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler } from '../utils/errors.js';
import { formatEventDetail } from '../utils/format.js';

export function registerGetEvent(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_get_event',
    'Get full details of a calendar event by ID. Returns description, attendees with RSVP status, recurrence rules, and reminders. Use calendar_list_events or calendar_search_events to find event IDs.',
    {
      calendar_id: z.string().default('primary').describe('Calendar ID containing the event'),
      event_id: z.string().describe('Event ID to retrieve'),
    },
    (params) =>
      safeToolHandler(async () => {
        const response = await calendar.events.get({
          calendarId: params.calendar_id,
          eventId: params.event_id,
        });

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify(formatEventDetail(response.data), null, 2),
          }],
        };
      }),
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/tools/get-event.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/get-event.ts src/tools/get-event.test.ts
git commit -m "feat: add calendar_get_event tool"
```

---

### Task 5: search-events tool

**Files:**
- Create: `src/tools/search-events.ts`
- Create: `src/tools/search-events.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/tools/search-events.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockEvents = { list: vi.fn() };
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: mockEvents })) },
}));

import { registerSearchEvents } from './search-events.js';

function createMockServer() {
  const handlers = new Map<string, Function>();
  return {
    tool: vi.fn((name: string, _desc: string, _schema: any, handler: Function) => {
      handlers.set(name, handler);
    }),
    call: (name: string, params: any) => handlers.get(name)!(params),
  };
}

describe('calendar_search_events', () => {
  beforeEach(() => { mockEvents.list.mockReset(); });

  it('passes query to Google API q parameter', async () => {
    mockEvents.list.mockResolvedValueOnce({ data: { items: [] } });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerSearchEvents(server as any, google.calendar({ version: 'v3' }));
    await server.call('calendar_search_events', {
      query: 'standup', calendar_id: 'primary', max_results: 10,
    });

    expect(mockEvents.list).toHaveBeenCalledWith(
      expect.objectContaining({
        calendarId: 'primary',
        q: 'standup',
        singleEvents: true,
        orderBy: 'startTime',
        maxResults: 10,
      }),
    );
  });

  it('does NOT set timeMin/timeMax by default', async () => {
    mockEvents.list.mockResolvedValueOnce({ data: { items: [] } });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerSearchEvents(server as any, google.calendar({ version: 'v3' }));
    await server.call('calendar_search_events', {
      query: 'test', calendar_id: 'primary', max_results: 10,
    });

    const callArgs = mockEvents.list.mock.calls[0][0];
    expect(callArgs.timeMin).toBeUndefined();
    expect(callArgs.timeMax).toBeUndefined();
  });

  it('returns events with pagination', async () => {
    mockEvents.list.mockResolvedValueOnce({
      data: {
        items: [{
          id: 'e1', summary: 'Standup',
          start: { dateTime: '2026-03-20T09:00:00Z' },
          end: { dateTime: '2026-03-20T09:30:00Z' },
          status: 'confirmed',
        }],
        nextPageToken: 'next1',
      },
    });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerSearchEvents(server as any, google.calendar({ version: 'v3' }));
    const result = await server.call('calendar_search_events', {
      query: 'standup', calendar_id: 'primary', max_results: 10,
    });
    const parsed = JSON.parse(result.content[0].text);

    expect(parsed.events).toHaveLength(1);
    expect(parsed.next_page_token).toBe('next1');
    expect(parsed.has_more).toBe(true);
  });

  it('passes optional time range', async () => {
    mockEvents.list.mockResolvedValueOnce({ data: { items: [] } });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerSearchEvents(server as any, google.calendar({ version: 'v3' }));
    await server.call('calendar_search_events', {
      query: 'meeting',
      time_min: '2026-04-01T00:00:00Z',
      time_max: '2026-04-30T23:59:59Z',
    });

    expect(mockEvents.list).toHaveBeenCalledWith(
      expect.objectContaining({
        timeMin: '2026-04-01T00:00:00Z',
        timeMax: '2026-04-30T23:59:59Z',
      }),
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/tools/search-events.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/tools/search-events.ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/tools/search-events.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/search-events.ts src/tools/search-events.test.ts
git commit -m "feat: add calendar_search_events tool with pagination"
```

---

### Task 6: get-freebusy tool

**Files:**
- Create: `src/tools/get-freebusy.ts`
- Create: `src/tools/get-freebusy.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/tools/get-freebusy.test.ts
import { describe, it, expect, vi } from 'vitest';

const mockFreebusy = { query: vi.fn() };
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ freebusy: mockFreebusy })) },
}));

import { registerGetFreebusy } from './get-freebusy.js';

function createMockServer() {
  const handlers = new Map<string, Function>();
  return {
    tool: vi.fn((name: string, _desc: string, _schema: any, handler: Function) => {
      handlers.set(name, handler);
    }),
    call: (name: string, params: any) => handlers.get(name)!(params),
  };
}

describe('calendar_get_freebusy', () => {
  it('queries freebusy with default primary calendar', async () => {
    mockFreebusy.query.mockResolvedValueOnce({
      data: {
        calendars: {
          'primary': { busy: [{ start: '2026-03-20T09:00:00Z', end: '2026-03-20T10:00:00Z' }] },
        },
      },
    });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerGetFreebusy(server as any, google.calendar({ version: 'v3' }));
    const result = await server.call('calendar_get_freebusy', {
      time_min: '2026-03-20T00:00:00Z',
      time_max: '2026-03-20T23:59:59Z',
    });
    const parsed = JSON.parse(result.content[0].text);

    expect(parsed.calendars['primary'].busy).toHaveLength(1);
    expect(mockFreebusy.query).toHaveBeenCalledWith({
      requestBody: {
        timeMin: '2026-03-20T00:00:00Z',
        timeMax: '2026-03-20T23:59:59Z',
        items: [{ id: 'primary' }],
      },
    });
  });

  it('accepts multiple calendar_ids', async () => {
    mockFreebusy.query.mockResolvedValueOnce({
      data: { calendars: { 'cal1': { busy: [] }, 'cal2': { busy: [] } } },
    });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerGetFreebusy(server as any, google.calendar({ version: 'v3' }));
    await server.call('calendar_get_freebusy', {
      time_min: '2026-03-20T00:00:00Z',
      time_max: '2026-03-20T23:59:59Z',
      calendar_ids: ['cal1', 'cal2'],
    });

    expect(mockFreebusy.query).toHaveBeenCalledWith({
      requestBody: {
        timeMin: '2026-03-20T00:00:00Z',
        timeMax: '2026-03-20T23:59:59Z',
        items: [{ id: 'cal1' }, { id: 'cal2' }],
      },
    });
  });

  it('includes calendars with empty busy blocks', async () => {
    mockFreebusy.query.mockResolvedValueOnce({
      data: { calendars: { 'free-cal': { busy: [] } } },
    });

    const server = createMockServer();
    const { google } = require('googleapis');
    registerGetFreebusy(server as any, google.calendar({ version: 'v3' }));
    const result = await server.call('calendar_get_freebusy', {
      time_min: '2026-03-20T00:00:00Z',
      time_max: '2026-03-20T23:59:59Z',
      calendar_ids: ['free-cal'],
    });
    const parsed = JSON.parse(result.content[0].text);

    expect(parsed.calendars['free-cal'].busy).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/tools/get-freebusy.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/tools/get-freebusy.ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/tools/get-freebusy.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/get-freebusy.ts src/tools/get-freebusy.test.ts
git commit -m "feat: add calendar_get_freebusy tool"
```

---

### Task 7: Wire register.ts + Integration Verification

**Files:**
- Modify: `src/tools/register.ts`

- [ ] **Step 1: Update register.ts**

Replace the content of `src/tools/register.ts` with:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { registerListCalendars } from './list-calendars.js';
import { registerListEvents } from './list-events.js';
import { registerGetEvent } from './get-event.js';
import { registerSearchEvents } from './search-events.js';
import { registerGetFreebusy } from './get-freebusy.js';

export function registerTools(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  registerListCalendars(server, calendar);
  registerListEvents(server, calendar);
  registerGetEvent(server, calendar);
  registerSearchEvents(server, calendar);
  registerGetFreebusy(server, calendar);
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Verify build**

Run: `npm run build`
Expected: `dist/index.js` produced.

- [ ] **Step 4: Run full test suite**

Run: `npm test`
Expected: All tests pass across all files.

- [ ] **Step 5: Run coverage**

Run: `npm run test:coverage`
Expected: All new tool files have coverage. Overall >90%.

- [ ] **Step 6: Commit**

```bash
git add src/tools/register.ts
git commit -m "feat: register all 5 read tools in register.ts"
```

---

## Task Dependency Graph

```
Task 1 (format.ts updates)
  ├── Task 2 (list-calendars)     ─── depends on Task 1 (accessRole)
  ├── Task 3 (list-events)        ─── depends on Task 1 (buildPagination)
  ├── Task 4 (get-event)          ─── no dep on Task 1
  ├── Task 5 (search-events)      ─── depends on Task 1 (buildPagination)
  └── Task 6 (get-freebusy)       ─── no dep on Task 1
          │
          ▼
      Task 7 (register + verify)  ─── depends on all above
```

**Parallelizable after Task 1:** Tasks 2, 3, 4, 5, 6 are all independent of each other.

---

## Success Criteria Verification

| Criteria | Verified In |
|----------|-------------|
| list-calendars returns id, summary, primary, timezone, color, accessRole | Task 2 tests |
| list-events returns events in date range, recurring expanded, timezone-aware | Task 3 tests |
| get-event returns full details (attendees RSVP, recurrence, reminders) | Task 4 tests |
| search-events returns matching events across all fields | Task 5 tests |
| get-freebusy returns busy blocks for multiple calendars | Task 6 tests |
| Pagination works (page_token in, next_page_token + has_more out) | Tasks 3, 5 tests |
| All tools use safeToolHandler | All tool implementations |
