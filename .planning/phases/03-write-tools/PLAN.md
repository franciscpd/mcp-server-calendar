# Phase 3: Write Tools — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement 3 write tools (create, update, delete) so AI agents can manage calendar events with correct attendee notifications and partial-update semantics.

**Architecture:** One file per tool in `src/tools/`, registered via `register.ts`. Shared validation in `src/utils/validation.ts`. Each handler wrapped in `safeToolHandler`. Responses use `formatEventDetail` for create/update, confirmation object for delete.

**Tech Stack:** TypeScript, `googleapis` calendar_v3, `zod` for schema validation, `@modelcontextprotocol/sdk` McpServer

**Spec:** `.planning/phases/03-write-tools/BRAINSTORM.md`
**Context:** `.planning/phases/03-write-tools/03-CONTEXT.md`

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `src/utils/validation.ts` | Create | `validateEmail()`, `validateNotEmpty()`, `validateTimeRange()`, `validateDateTypeMatch()` |
| `src/utils/validation.test.ts` | Create | Tests for all validation functions |
| `src/tools/create-event.ts` | Create | `calendar_create_event` tool |
| `src/tools/create-event.test.ts` | Create | Tests for create-event |
| `src/tools/update-event.ts` | Create | `calendar_update_event` tool |
| `src/tools/update-event.test.ts` | Create | Tests for update-event |
| `src/tools/delete-event.ts` | Create | `calendar_delete_event` tool |
| `src/tools/delete-event.test.ts` | Create | Tests for delete-event |
| `src/tools/register.ts` | Modify | Import and register all 3 write tools |

---

### Task 1: Shared Validation Module

**Files:**
- Create: `src/utils/validation.ts`
- Create: `src/utils/validation.test.ts`

- [ ] **Step 1: Write failing tests for all validation functions**

Create `src/utils/validation.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { validateEmail, validateNotEmpty, validateTimeRange, validateDateTypeMatch } from './validation.js';

describe('validateEmail', () => {
  it('accepts valid email addresses', () => {
    expect(() => validateEmail('user@example.com')).not.toThrow();
    expect(() => validateEmail('name+tag@domain.co.uk')).not.toThrow();
  });

  it('rejects emails without @', () => {
    expect(() => validateEmail('invalid')).toThrow("Invalid email address: 'invalid'");
  });

  it('rejects emails without domain dot', () => {
    expect(() => validateEmail('user@domain')).toThrow("Invalid email address: 'user@domain'");
  });

  it('rejects empty string', () => {
    expect(() => validateEmail('')).toThrow("Invalid email address: ''");
  });
});

describe('validateNotEmpty', () => {
  it('accepts non-empty strings', () => {
    expect(() => validateNotEmpty('hello', 'summary')).not.toThrow();
  });

  it('rejects empty string', () => {
    expect(() => validateNotEmpty('', 'summary')).toThrow("Field 'summary' cannot be empty");
  });

  it('rejects whitespace-only string', () => {
    expect(() => validateNotEmpty('   ', 'summary')).toThrow("Field 'summary' cannot be empty");
  });
});

describe('validateTimeRange', () => {
  it('accepts start before end', () => {
    expect(() => validateTimeRange(
      '2026-03-25T14:00:00-03:00',
      '2026-03-25T15:00:00-03:00',
    )).not.toThrow();
  });

  it('rejects start equal to end', () => {
    expect(() => validateTimeRange(
      '2026-03-25T14:00:00Z',
      '2026-03-25T14:00:00Z',
    )).toThrow('start must be before end');
  });

  it('rejects start after end', () => {
    expect(() => validateTimeRange(
      '2026-03-25T16:00:00Z',
      '2026-03-25T14:00:00Z',
    )).toThrow('start must be before end');
  });

  it('handles different timezone offsets correctly', () => {
    // 14:00 UTC-3 = 17:00 UTC, which is after 15:00 UTC
    expect(() => validateTimeRange(
      '2026-03-25T14:00:00-03:00',
      '2026-03-25T15:00:00Z',
    )).toThrow('start must be before end');
  });
});

describe('validateDateTypeMatch', () => {
  it('accepts both all-day', () => {
    expect(() => validateDateTypeMatch('2026-03-25', '2026-03-26')).not.toThrow();
  });

  it('accepts both timed', () => {
    expect(() => validateDateTypeMatch(
      '2026-03-25T14:00:00Z',
      '2026-03-25T15:00:00Z',
    )).not.toThrow();
  });

  it('rejects all-day start with timed end', () => {
    expect(() => validateDateTypeMatch(
      '2026-03-25',
      '2026-03-25T15:00:00Z',
    )).toThrow('Start and end must both be dates or both be date-times');
  });

  it('rejects timed start with all-day end', () => {
    expect(() => validateDateTypeMatch(
      '2026-03-25T14:00:00Z',
      '2026-03-26',
    )).toThrow('Start and end must both be dates or both be date-times');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/utils/validation.test.ts`
Expected: FAIL — module `./validation.js` not found.

- [ ] **Step 3: Write the implementation**

Create `src/utils/validation.ts`:

```typescript
import { isAllDay } from './date.js';

export function validateEmail(email: string): void {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`Invalid email address: '${email}'`);
  }
}

export function validateNotEmpty(value: string, field: string): void {
  if (!value.trim()) {
    throw new Error(`Field '${field}' cannot be empty`);
  }
}

export function validateTimeRange(start: string, end: string): void {
  if (new Date(start).getTime() >= new Date(end).getTime()) {
    throw new Error(`Event start must be before end: start='${start}' end='${end}'`);
  }
}

export function validateDateTypeMatch(start: string, end: string): void {
  if (isAllDay(start) !== isAllDay(end)) {
    throw new Error('Start and end must both be dates or both be date-times.');
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/utils/validation.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/validation.ts src/utils/validation.test.ts
git commit -m "feat: add shared validation module for write tools"
```

---

### Task 2: create-event tool

**Files:**
- Create: `src/tools/create-event.ts`
- Create: `src/tools/create-event.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/tools/create-event.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerCreateEvent } from './create-event.js';
import { createMockServer } from './test-helpers.js';

const mockEventsInsert = vi.fn();
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: { insert: mockEventsInsert } })) },
}));

describe('registerCreateEvent', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool', () => {
    registerCreateEvent(server as any, calendar as any);
    expect(server.has('calendar_create_event')).toBe(true);
  });

  it('creates a timed event with all fields', async () => {
    mockEventsInsert.mockResolvedValueOnce({
      data: {
        id: 'new-evt', summary: 'Team Meeting',
        start: { dateTime: '2026-03-25T14:00:00-03:00' },
        end: { dateTime: '2026-03-25T15:00:00-03:00' },
        location: 'Room A', description: 'Discuss Q2 goals',
        attendees: [
          { email: 'alice@co.com', responseStatus: 'needsAction' },
        ],
        status: 'confirmed', hangoutLink: 'https://meet.google.com/abc',
        reminders: { useDefault: true },
      },
    });

    registerCreateEvent(server as any, calendar as any);
    const result = await server.call('calendar_create_event', {
      summary: 'Team Meeting',
      start: '2026-03-25T14:00:00-03:00',
      end: '2026-03-25T15:00:00-03:00',
      description: 'Discuss Q2 goals',
      location: 'Room A',
      attendees: ['alice@co.com'],
      send_notifications: true,
    }) as any;

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.id).toBe('new-evt');
    expect(parsed.attendees).toEqual([
      { email: 'alice@co.com', responseStatus: 'needsAction' },
    ]);

    expect(mockEventsInsert).toHaveBeenCalledWith({
      calendarId: 'primary',
      sendUpdates: 'all',
      requestBody: expect.objectContaining({
        summary: 'Team Meeting',
        start: { dateTime: '2026-03-25T14:00:00-03:00' },
        end: { dateTime: '2026-03-25T15:00:00-03:00' },
        description: 'Discuss Q2 goals',
        location: 'Room A',
        attendees: [{ email: 'alice@co.com' }],
      }),
    });
  });

  it('creates all-day event without end (auto-calculates end)', async () => {
    mockEventsInsert.mockResolvedValueOnce({
      data: {
        id: 'allday-evt', summary: 'Day Off',
        start: { date: '2026-03-25' },
        end: { date: '2026-03-26' },
        status: 'confirmed',
      },
    });

    registerCreateEvent(server as any, calendar as any);
    await server.call('calendar_create_event', {
      summary: 'Day Off',
      start: '2026-03-25',
    });

    expect(mockEventsInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        requestBody: expect.objectContaining({
          start: { date: '2026-03-25' },
          end: { date: '2026-03-26' },
        }),
      }),
    );
  });

  it('maps attendees from string[] to [{email}]', async () => {
    mockEventsInsert.mockResolvedValueOnce({ data: { id: 'e1', summary: 'Test', start: { dateTime: '2026-03-25T10:00:00Z' }, end: { dateTime: '2026-03-25T11:00:00Z' } } });

    registerCreateEvent(server as any, calendar as any);
    await server.call('calendar_create_event', {
      summary: 'Test',
      start: '2026-03-25T10:00:00Z',
      end: '2026-03-25T11:00:00Z',
      attendees: ['a@b.com', 'c@d.com'],
    });

    const body = mockEventsInsert.mock.calls[0][0].requestBody;
    expect(body.attendees).toEqual([{ email: 'a@b.com' }, { email: 'c@d.com' }]);
  });

  it('rejects invalid email before API call', async () => {
    registerCreateEvent(server as any, calendar as any);
    const result = await server.call('calendar_create_event', {
      summary: 'Test',
      start: '2026-03-25T10:00:00Z',
      end: '2026-03-25T11:00:00Z',
      attendees: ['not-an-email'],
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Invalid email');
    expect(mockEventsInsert).not.toHaveBeenCalled();
  });

  it('rejects empty summary', async () => {
    registerCreateEvent(server as any, calendar as any);
    const result = await server.call('calendar_create_event', {
      summary: '  ',
      start: '2026-03-25T10:00:00Z',
      end: '2026-03-25T11:00:00Z',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('cannot be empty');
    expect(mockEventsInsert).not.toHaveBeenCalled();
  });

  it('rejects timed event without end', async () => {
    registerCreateEvent(server as any, calendar as any);
    const result = await server.call('calendar_create_event', {
      summary: 'Test',
      start: '2026-03-25T10:00:00Z',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('End time is required for timed events');
    expect(mockEventsInsert).not.toHaveBeenCalled();
  });

  it('rejects mixed date types (all-day start + timed end)', async () => {
    registerCreateEvent(server as any, calendar as any);
    const result = await server.call('calendar_create_event', {
      summary: 'Test',
      start: '2026-03-25',
      end: '2026-03-25T17:00:00Z',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('both be dates or both be date-times');
    expect(mockEventsInsert).not.toHaveBeenCalled();
  });

  it('uses sendUpdates none when send_notifications is false', async () => {
    mockEventsInsert.mockResolvedValueOnce({ data: { id: 'e1', summary: 'Silent', start: { dateTime: '2026-03-25T10:00:00Z' }, end: { dateTime: '2026-03-25T11:00:00Z' } } });

    registerCreateEvent(server as any, calendar as any);
    await server.call('calendar_create_event', {
      summary: 'Silent',
      start: '2026-03-25T10:00:00Z',
      end: '2026-03-25T11:00:00Z',
      send_notifications: false,
    });

    expect(mockEventsInsert).toHaveBeenCalledWith(
      expect.objectContaining({ sendUpdates: 'none' }),
    );
  });

  it('includes timezone in start/end when provided', async () => {
    mockEventsInsert.mockResolvedValueOnce({ data: { id: 'e1', summary: 'TZ Test', start: { dateTime: '2026-03-25T10:00:00Z' }, end: { dateTime: '2026-03-25T11:00:00Z' } } });

    registerCreateEvent(server as any, calendar as any);
    await server.call('calendar_create_event', {
      summary: 'TZ Test',
      start: '2026-03-25T10:00:00Z',
      end: '2026-03-25T11:00:00Z',
      timezone: 'America/Sao_Paulo',
    });

    const body = mockEventsInsert.mock.calls[0][0].requestBody;
    expect(body.start.timeZone).toBe('America/Sao_Paulo');
    expect(body.end.timeZone).toBe('America/Sao_Paulo');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/tools/create-event.test.ts`
Expected: FAIL — module `./create-event.js` not found.

- [ ] **Step 3: Write the implementation**

Create `src/tools/create-event.ts`:

```typescript
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler } from '../utils/errors.js';
import { formatEventDetail } from '../utils/format.js';
import { validateDateInput, buildEventDateTime, isAllDay, calculateAllDayEnd } from '../utils/date.js';
import { validateEmail, validateNotEmpty, validateTimeRange, validateDateTypeMatch } from '../utils/validation.js';

export function registerCreateEvent(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_create_event',
    'Create a new calendar event. Supports timed events (ISO 8601 with timezone) and all-day events (date string). When attendees are provided, Google sends invitation emails automatically (unless send_notifications is false).',
    {
      calendar_id: z.string().default('primary').describe('Calendar ID to create event in'),
      summary: z.string().describe('Event title'),
      start: z.string().describe('Start time (ISO 8601). All-day: "2026-03-25". Timed: "2026-03-25T14:00:00-03:00"'),
      end: z.string().optional().describe('End time (ISO 8601). Required for timed events. All-day: auto-calculated as start+1 day if omitted'),
      description: z.string().optional().describe('Event description'),
      location: z.string().optional().describe('Event location'),
      attendees: z.array(z.string()).optional().describe('Attendee email addresses'),
      recurrence: z.array(z.string()).optional().describe('RRULE strings for recurring events'),
      timezone: z.string().optional().describe('IANA timezone (e.g. "America/Sao_Paulo")'),
      reminders: z.array(z.object({
        method: z.enum(['email', 'popup']),
        minutes: z.number().int().min(0).max(40320),
      })).optional().describe('Override reminders'),
      visibility: z.enum(['default', 'public', 'private', 'confidential']).optional().describe('Event visibility'),
      color_id: z.string().optional().describe('Google Calendar color ID'),
      send_notifications: z.boolean().default(true).describe('Send invitation emails to attendees'),
    },
    (params) =>
      safeToolHandler(async () => {
        // Validate inputs
        validateNotEmpty(params.summary, 'summary');
        validateDateInput(params.start);

        let end = params.end;
        if (end) {
          validateDateInput(end);
          validateDateTypeMatch(params.start, end);
          if (!isAllDay(params.start)) {
            validateTimeRange(params.start, end);
          }
        } else if (isAllDay(params.start)) {
          end = calculateAllDayEnd(params.start);
        } else {
          throw new Error('End time is required for timed events. Provide an end time or use date-only format for all-day events.');
        }

        if (params.attendees) {
          for (const email of params.attendees) {
            validateEmail(email);
          }
        }

        // Build request body
        const startDt = { ...buildEventDateTime(params.start), ...(params.timezone ? { timeZone: params.timezone } : {}) };
        const endDt = { ...buildEventDateTime(end), ...(params.timezone ? { timeZone: params.timezone } : {}) };

        const requestBody: calendar_v3.Schema$Event = {
          summary: params.summary,
          start: startDt,
          end: endDt,
        };

        if (params.description) requestBody.description = params.description;
        if (params.location) requestBody.location = params.location;
        if (params.attendees) requestBody.attendees = params.attendees.map((email) => ({ email }));
        if (params.recurrence) requestBody.recurrence = params.recurrence;
        if (params.reminders) {
          requestBody.reminders = {
            useDefault: false,
            overrides: params.reminders,
          };
        }
        if (params.visibility) requestBody.visibility = params.visibility;
        if (params.color_id) requestBody.colorId = params.color_id;

        const response = await calendar.events.insert({
          calendarId: params.calendar_id,
          sendUpdates: params.send_notifications ? 'all' : 'none',
          requestBody,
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

Run: `npx vitest run src/tools/create-event.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/create-event.ts src/tools/create-event.test.ts
git commit -m "feat: add calendar_create_event tool"
```

---

### Task 3: update-event tool

**Files:**
- Create: `src/tools/update-event.ts`
- Create: `src/tools/update-event.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/tools/update-event.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerUpdateEvent } from './update-event.js';
import { createMockServer } from './test-helpers.js';

const mockEventsPatch = vi.fn();
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: { patch: mockEventsPatch } })) },
}));

describe('registerUpdateEvent', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool', () => {
    registerUpdateEvent(server as any, calendar as any);
    expect(server.has('calendar_update_event')).toBe(true);
  });

  it('uses events.patch with only provided fields', async () => {
    mockEventsPatch.mockResolvedValueOnce({
      data: {
        id: 'evt-1', summary: 'Updated Title',
        start: { dateTime: '2026-03-25T14:00:00Z' },
        end: { dateTime: '2026-03-25T15:00:00Z' },
        status: 'confirmed',
      },
    });

    registerUpdateEvent(server as any, calendar as any);
    await server.call('calendar_update_event', {
      event_id: 'evt-1',
      summary: 'Updated Title',
    });

    const callArgs = mockEventsPatch.mock.calls[0][0];
    expect(callArgs.eventId).toBe('evt-1');
    expect(callArgs.calendarId).toBe('primary');
    expect(callArgs.requestBody).toEqual({ summary: 'Updated Title' });
  });

  it('does not include omitted fields in requestBody', async () => {
    mockEventsPatch.mockResolvedValueOnce({
      data: { id: 'evt-1', summary: 'Test', start: { dateTime: '2026-03-25T14:00:00Z' }, end: { dateTime: '2026-03-25T15:00:00Z' } },
    });

    registerUpdateEvent(server as any, calendar as any);
    await server.call('calendar_update_event', {
      event_id: 'evt-1',
      location: 'New Room',
    });

    const body = mockEventsPatch.mock.calls[0][0].requestBody;
    expect(body).toEqual({ location: 'New Room' });
    expect(body).not.toHaveProperty('summary');
    expect(body).not.toHaveProperty('start');
    expect(body).not.toHaveProperty('description');
  });

  it('validates provided email addresses', async () => {
    registerUpdateEvent(server as any, calendar as any);
    const result = await server.call('calendar_update_event', {
      event_id: 'evt-1',
      attendees: ['bad-email'],
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Invalid email');
    expect(mockEventsPatch).not.toHaveBeenCalled();
  });

  it('validates provided date fields', async () => {
    registerUpdateEvent(server as any, calendar as any);
    const result = await server.call('calendar_update_event', {
      event_id: 'evt-1',
      start: 'not-a-date',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Invalid date format');
    expect(mockEventsPatch).not.toHaveBeenCalled();
  });

  it('returns formatEventDetail of updated event', async () => {
    mockEventsPatch.mockResolvedValueOnce({
      data: {
        id: 'evt-1', summary: 'Updated',
        start: { dateTime: '2026-03-25T14:00:00Z' },
        end: { dateTime: '2026-03-25T15:00:00Z' },
        attendees: [{ email: 'a@b.com', responseStatus: 'accepted' }],
        reminders: { useDefault: true },
        status: 'confirmed',
      },
    });

    registerUpdateEvent(server as any, calendar as any);
    const result = await server.call('calendar_update_event', {
      event_id: 'evt-1',
      summary: 'Updated',
    }) as any;

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.id).toBe('evt-1');
    expect(parsed.attendees).toEqual([{ email: 'a@b.com', responseStatus: 'accepted' }]);
  });

  it('rejects start after end when both provided', async () => {
    registerUpdateEvent(server as any, calendar as any);
    const result = await server.call('calendar_update_event', {
      event_id: 'evt-1',
      start: '2026-03-25T16:00:00Z',
      end: '2026-03-25T14:00:00Z',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('start must be before end');
    expect(mockEventsPatch).not.toHaveBeenCalled();
  });

  it('uses sendUpdates none when send_notifications is false', async () => {
    mockEventsPatch.mockResolvedValueOnce({
      data: { id: 'evt-1', summary: 'Test', start: { dateTime: '2026-03-25T14:00:00Z' }, end: { dateTime: '2026-03-25T15:00:00Z' } },
    });

    registerUpdateEvent(server as any, calendar as any);
    await server.call('calendar_update_event', {
      event_id: 'evt-1',
      summary: 'Test',
      send_notifications: false,
    });

    expect(mockEventsPatch).toHaveBeenCalledWith(
      expect.objectContaining({ sendUpdates: 'none' }),
    );
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/tools/update-event.test.ts`
Expected: FAIL — module `./update-event.js` not found.

- [ ] **Step 3: Write the implementation**

Create `src/tools/update-event.ts`:

```typescript
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler } from '../utils/errors.js';
import { formatEventDetail } from '../utils/format.js';
import { validateDateInput, buildEventDateTime, isAllDay } from '../utils/date.js';
import { validateEmail, validateNotEmpty, validateTimeRange, validateDateTypeMatch } from '../utils/validation.js';

export function registerUpdateEvent(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_update_event',
    'Update an existing calendar event. Only specified fields are changed (patch semantics). Omitted fields remain unchanged. Use calendar_list_events or calendar_search_events to find event IDs.',
    {
      calendar_id: z.string().default('primary').describe('Calendar ID containing the event'),
      event_id: z.string().describe('Event ID to update'),
      summary: z.string().optional().describe('New event title'),
      start: z.string().optional().describe('New start time (ISO 8601)'),
      end: z.string().optional().describe('New end time (ISO 8601)'),
      description: z.string().optional().describe('New description'),
      location: z.string().optional().describe('New location'),
      attendees: z.array(z.string()).optional().describe('Replace attendee list (email addresses)'),
      recurrence: z.array(z.string()).optional().describe('Replace recurrence rules'),
      timezone: z.string().optional().describe('IANA timezone'),
      reminders: z.array(z.object({
        method: z.enum(['email', 'popup']),
        minutes: z.number().int().min(0).max(40320),
      })).optional().describe('Replace reminders'),
      visibility: z.enum(['default', 'public', 'private', 'confidential']).optional().describe('New visibility'),
      color_id: z.string().optional().describe('New color ID'),
      send_notifications: z.boolean().default(true).describe('Send update emails to attendees'),
    },
    (params) =>
      safeToolHandler(async () => {
        // Validate provided fields
        if (params.summary !== undefined) validateNotEmpty(params.summary, 'summary');
        if (params.start) validateDateInput(params.start);
        if (params.end) validateDateInput(params.end);
        if (params.start && params.end) {
          validateDateTypeMatch(params.start, params.end);
          if (!isAllDay(params.start)) {
            validateTimeRange(params.start, params.end);
          }
        }
        if (params.attendees) {
          for (const email of params.attendees) {
            validateEmail(email);
          }
        }

        // Build requestBody with ONLY provided fields
        const requestBody: calendar_v3.Schema$Event = {};

        if (params.summary !== undefined) requestBody.summary = params.summary;
        if (params.start) {
          requestBody.start = { ...buildEventDateTime(params.start), ...(params.timezone ? { timeZone: params.timezone } : {}) };
        }
        if (params.end) {
          requestBody.end = { ...buildEventDateTime(params.end), ...(params.timezone ? { timeZone: params.timezone } : {}) };
        }
        if (params.description !== undefined) requestBody.description = params.description;
        if (params.location !== undefined) requestBody.location = params.location;
        if (params.attendees) requestBody.attendees = params.attendees.map((email) => ({ email }));
        if (params.recurrence) requestBody.recurrence = params.recurrence;
        if (params.reminders) {
          requestBody.reminders = { useDefault: false, overrides: params.reminders };
        }
        if (params.visibility) requestBody.visibility = params.visibility;
        if (params.color_id) requestBody.colorId = params.color_id;

        const response = await calendar.events.patch({
          calendarId: params.calendar_id,
          eventId: params.event_id,
          sendUpdates: params.send_notifications ? 'all' : 'none',
          requestBody,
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

Run: `npx vitest run src/tools/update-event.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/update-event.ts src/tools/update-event.test.ts
git commit -m "feat: add calendar_update_event tool with patch semantics"
```

---

### Task 4: delete-event tool

**Files:**
- Create: `src/tools/delete-event.ts`
- Create: `src/tools/delete-event.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/tools/delete-event.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { google } from 'googleapis';
import { registerDeleteEvent } from './delete-event.js';
import { createMockServer } from './test-helpers.js';

const mockEventsGet = vi.fn();
const mockEventsDelete = vi.fn();
vi.mock('googleapis', () => ({
  google: { calendar: vi.fn(() => ({ events: { get: mockEventsGet, delete: mockEventsDelete } })) },
}));

describe('registerDeleteEvent', () => {
  const calendar = google.calendar({ version: 'v3', auth: {} as any });
  let server: ReturnType<typeof createMockServer>;

  beforeEach(() => {
    server = createMockServer();
    vi.clearAllMocks();
  });

  it('registers the tool', () => {
    registerDeleteEvent(server as any, calendar as any);
    expect(server.has('calendar_delete_event')).toBe(true);
  });

  it('pre-fetches event, deletes, and returns confirmation', async () => {
    mockEventsGet.mockResolvedValueOnce({
      data: { id: 'evt-1', summary: 'Meeting to delete' },
    });
    mockEventsDelete.mockResolvedValueOnce({});

    registerDeleteEvent(server as any, calendar as any);
    const result = await server.call('calendar_delete_event', {
      event_id: 'evt-1',
    }) as any;

    const parsed = JSON.parse(result.content[0].text);
    expect(parsed).toEqual({
      deleted: true,
      event_id: 'evt-1',
      summary: 'Meeting to delete',
    });

    expect(mockEventsGet).toHaveBeenCalledWith({
      calendarId: 'primary',
      eventId: 'evt-1',
    });
    expect(mockEventsDelete).toHaveBeenCalledWith({
      calendarId: 'primary',
      eventId: 'evt-1',
      sendUpdates: 'all',
    });
  });

  it('returns friendly error when event not found (404 on get)', async () => {
    mockEventsGet.mockRejectedValueOnce(
      Object.assign(new Error('Not Found'), { response: { status: 404 } }),
    );

    registerDeleteEvent(server as any, calendar as any);
    const result = await server.call('calendar_delete_event', {
      event_id: 'nonexistent',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('not found');
    expect(result.content[0].text).toContain('nonexistent');
    expect(mockEventsDelete).not.toHaveBeenCalled();
  });

  it('returns error when get succeeds but delete fails (403)', async () => {
    mockEventsGet.mockResolvedValueOnce({
      data: { id: 'evt-1', summary: 'Protected Event' },
    });
    mockEventsDelete.mockRejectedValueOnce(
      Object.assign(new Error('Forbidden'), { response: { status: 403 } }),
    );

    registerDeleteEvent(server as any, calendar as any);
    const result = await server.call('calendar_delete_event', {
      event_id: 'evt-1',
    }) as any;

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('permissions');
  });

  it('uses sendUpdates none when send_notifications is false', async () => {
    mockEventsGet.mockResolvedValueOnce({ data: { id: 'evt-1', summary: 'Silent Delete' } });
    mockEventsDelete.mockResolvedValueOnce({});

    registerDeleteEvent(server as any, calendar as any);
    await server.call('calendar_delete_event', {
      event_id: 'evt-1',
      send_notifications: false,
    });

    expect(mockEventsDelete).toHaveBeenCalledWith(
      expect.objectContaining({ sendUpdates: 'none' }),
    );
  });

  it('uses custom calendar_id', async () => {
    mockEventsGet.mockResolvedValueOnce({ data: { id: 'evt-1', summary: 'Test' } });
    mockEventsDelete.mockResolvedValueOnce({});

    registerDeleteEvent(server as any, calendar as any);
    await server.call('calendar_delete_event', {
      event_id: 'evt-1',
      calendar_id: 'work@group.calendar.google.com',
    });

    expect(mockEventsGet).toHaveBeenCalledWith({
      calendarId: 'work@group.calendar.google.com',
      eventId: 'evt-1',
    });
    expect(mockEventsDelete).toHaveBeenCalledWith(
      expect.objectContaining({ calendarId: 'work@group.calendar.google.com' }),
    );
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/tools/delete-event.test.ts`
Expected: FAIL — module `./delete-event.js` not found.

- [ ] **Step 3: Write the implementation**

Create `src/tools/delete-event.ts`:

```typescript
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { safeToolHandler, toolError } from '../utils/errors.js';

interface GaxiosErrorLike {
  response?: { status?: number };
}

export function registerDeleteEvent(
  server: McpServer,
  calendar: calendar_v3.Calendar,
): void {
  server.tool(
    'calendar_delete_event',
    'Delete a calendar event by ID. Google sends cancellation emails to attendees automatically (unless send_notifications is false). Use calendar_list_events or calendar_search_events to find event IDs.',
    {
      calendar_id: z.string().default('primary').describe('Calendar ID containing the event'),
      event_id: z.string().describe('Event ID to delete'),
      send_notifications: z.boolean().default(true).describe('Send cancellation emails to attendees'),
    },
    (params) =>
      safeToolHandler(async () => {
        // Pre-fetch to get event summary for confirmation
        let summary: string;
        try {
          const event = await calendar.events.get({
            calendarId: params.calendar_id,
            eventId: params.event_id,
          });
          summary = event.data.summary ?? '(no title)';
        } catch (error) {
          const gaxios = error as Error & GaxiosErrorLike;
          if (gaxios.response?.status === 404) {
            return toolError(`Event not found: eventId='${params.event_id}' in calendar '${params.calendar_id}'`);
          }
          throw error; // Re-throw for safeToolHandler to handle
        }

        // If delete throws (e.g., 404 race condition where event was deleted between
        // get and delete, or 403 permission error), safeToolHandler catches it via categorizeError.
        await calendar.events.delete({
          calendarId: params.calendar_id,
          eventId: params.event_id,
          sendUpdates: params.send_notifications ? 'all' : 'none',
        });

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              deleted: true,
              event_id: params.event_id,
              summary,
            }, null, 2),
          }],
        };
      }),
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/tools/delete-event.test.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/delete-event.ts src/tools/delete-event.test.ts
git commit -m "feat: add calendar_delete_event tool"
```

---

### Task 5: Wire register.ts + Integration Verification

**Files:**
- Modify: `src/tools/register.ts`

- [ ] **Step 1: Update register.ts**

Add the 3 write tool imports and registrations to `src/tools/register.ts`:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { calendar_v3 } from 'googleapis';
import { registerListCalendars } from './list-calendars.js';
import { registerListEvents } from './list-events.js';
import { registerGetEvent } from './get-event.js';
import { registerSearchEvents } from './search-events.js';
import { registerGetFreebusy } from './get-freebusy.js';
import { registerCreateEvent } from './create-event.js';
import { registerUpdateEvent } from './update-event.js';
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
  registerCreateEvent(server, calendar);
  registerUpdateEvent(server, calendar);
  registerDeleteEvent(server, calendar);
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

- [ ] **Step 5: Commit**

```bash
git add src/tools/register.ts
git commit -m "feat: register all 3 write tools in register.ts"
```

---

## Task Dependency Graph

```
Task 1 (validation.ts)
  ├── Task 2 (create-event)     ─── depends on Task 1
  ├── Task 3 (update-event)     ─── depends on Task 1
  └── Task 4 (delete-event)     ─── no dep on Task 1
          │
          ▼
      Task 5 (register + verify) ─── depends on all above
```

**Parallelizable after Task 1:** Tasks 2, 3, 4 are all independent of each other.

---

## Success Criteria Verification

| Criteria | Verified In |
|----------|-------------|
| create-event creates timed events with all fields, Google sends invitations (WRIT-01, WRIT-05) | Task 2 tests |
| create-event creates all-day events with exclusive end-date encoding (WRIT-02) | Task 2 tests |
| update-event with partial fields changes only those fields via events.patch (WRIT-03) | Task 3 tests |
| delete-event removes event, Google sends cancellation emails (WRIT-04, WRIT-05) | Task 4 tests |
| Timed event without end rejected with clear error | Task 2 tests |
| Mixed date types (all-day + timed) rejected | Task 2 tests |
| Invalid emails rejected before API call | Tasks 2, 3 tests |
| send_notifications controls sendUpdates param | Tasks 2, 3, 4 tests |
| All tools use safeToolHandler | All tool implementations |
