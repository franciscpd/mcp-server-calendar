# Phase 2: Read Tools — Design Spec

**Date:** 2026-03-20
**Approach:** A — One file per tool, mirroring Gmail server pattern
**Status:** Approved

## Overview

Implement 5 read-only tools for Google Calendar: list-calendars, list-events, get-event, search-events, get-freebusy. Each tool lives in its own file following the Gmail server pattern. Pagination exposed via `page_token` input / `next_page_token` + `has_more` output (snake_case, consistent with Gmail). Existing `format.ts` helpers handle response shaping. Existing `safeToolHandler` wraps every handler.

## File Map

### New Files

| File | Responsibility |
|------|----------------|
| `src/tools/list-calendars.ts` | `calendar_list_calendars` — list all calendars |
| `src/tools/list-events.ts` | `calendar_list_events` — list events in date range with pagination |
| `src/tools/get-event.ts` | `calendar_get_event` — get full event details |
| `src/tools/search-events.ts` | `calendar_search_events` — free-text search with pagination |
| `src/tools/get-freebusy.ts` | `calendar_get_freebusy` — check availability |

### Modified Files

| File | Changes |
|------|---------|
| `src/tools/register.ts` | Import and register all 5 tools |
| `src/utils/format.ts` | Add `accessRole` to `FormattedCalendar` and `formatCalendar()`. Add `buildPagination()` helper. |

## Tool Designs

### 1. `calendar_list_calendars`

**File:** `src/tools/list-calendars.ts`
**API:** `calendar.calendarList.list()`
**Params:** None
**No pagination** — Google returns all calendars in one response.

**Response shape:**
```typescript
{
  calendars: FormattedCalendar[]  // id, summary, primary, timeZone, backgroundColor, accessRole
}
```

**Registration:**
```typescript
server.tool(
  'calendar_list_calendars',
  'List all calendars the user has access to. Returns id, name, timezone, color, and access role (owner/reader/writer).',
  {},  // no params
  handler
)
```

### 2. `calendar_list_events`

**File:** `src/tools/list-events.ts`
**API:** `calendar.events.list()`
**Key API params:** `calendarId`, `timeMin`, `timeMax`, `maxResults`, `singleEvents: true`, `orderBy: 'startTime'`, `pageToken`

**Tool params (snake_case, mapped to camelCase internally):**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `calendar_id` | string | `'primary'` | Calendar to list events from |
| `time_min` | string | now (ISO 8601) | Start of time range |
| `time_max` | string | now + 7 days | End of time range |
| `max_results` | number (1-2500) | `10` | Max events per page |
| `page_token` | string? | — | Pagination token |

**Response shape:**
```typescript
{
  events: FormattedEvent[],
  next_page_token: string | null,
  has_more: boolean
}
```

**Key behaviors:**
- `singleEvents: true` — recurring events expanded into individual instances
- `orderBy: 'startTime'` — chronological order (requires `singleEvents: true`)
- `time_min` defaults to `new Date().toISOString()` if not provided
- `time_max` defaults to 7 days after `time_min` if not provided

### 3. `calendar_get_event`

**File:** `src/tools/get-event.ts`
**API:** `calendar.events.get()`

**Tool params:**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `calendar_id` | string | `'primary'` | Calendar containing the event |
| `event_id` | string (required) | — | Event ID to retrieve |

**Response shape:**
```typescript
FormattedEventDetail  // id, summary, start, end, location, full description, attendees with RSVP, recurrence, reminders, status, hangoutLink
```

**No pagination.**

### 4. `calendar_search_events`

**File:** `src/tools/search-events.ts`
**API:** `calendar.events.list()` with `q` parameter

**Tool params:**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `calendar_id` | string | `'primary'` | Calendar to search |
| `query` | string (required) | — | Free-text search query |
| `time_min` | string? | — | Optional start of time range |
| `time_max` | string? | — | Optional end of time range |
| `max_results` | number (1-2500) | `10` | Max events per page |
| `page_token` | string? | — | Pagination token |

**Response shape:** Same as list-events:
```typescript
{
  events: FormattedEvent[],
  next_page_token: string | null,
  has_more: boolean
}
```

**Key behaviors:**
- `singleEvents: true` + `orderBy: 'startTime'`
- NO default time range — searches all events past and future
- `q` parameter searches across summaries, descriptions, locations, attendee names

### 5. `calendar_get_freebusy`

**File:** `src/tools/get-freebusy.ts`
**API:** `calendar.freebusy.query()`

**Tool params:**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `time_min` | string (required) | — | Start of time range (ISO 8601) |
| `time_max` | string (required) | — | End of time range (ISO 8601) |
| `calendar_ids` | string[] | `['primary']` | Calendars to check |

**Response shape:**
```typescript
FormattedFreeBusy  // { calendars: { [calId]: { busy: [{ start, end }] } } }
```

**Key behaviors:**
- Calendars with zero busy blocks included with empty array (agent can confirm availability)
- No pagination

## Modifications to Existing Files

### `src/utils/format.ts`

**Add `accessRole` to `FormattedCalendar`:**
```typescript
export interface FormattedCalendar {
  id: string | null;
  summary: string | null;
  primary: boolean;
  timeZone: string | null;
  backgroundColor: string | null;
  accessRole: string | null;  // NEW
}
```

Update `formatCalendar()` to include `accessRole: cal.accessRole ?? null`.

**Add `buildPagination` helper (mirrors Gmail):**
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

### `src/tools/register.ts`

Import and call all 5 register functions:
```typescript
import { registerListCalendars } from './list-calendars.js';
import { registerListEvents } from './list-events.js';
import { registerGetEvent } from './get-event.js';
import { registerSearchEvents } from './search-events.js';
import { registerGetFreebusy } from './get-freebusy.js';

export function registerTools(server: McpServer, calendar: calendar_v3.Calendar): void {
  registerListCalendars(server, calendar);
  registerListEvents(server, calendar);
  registerGetEvent(server, calendar);
  registerSearchEvents(server, calendar);
  registerGetFreebusy(server, calendar);
}
```

## Naming Convention

All tool parameter names use **snake_case** to match the Gmail server convention:
- `calendar_id` (not `calendarId`)
- `time_min`, `time_max` (not `timeMin`, `timeMax`)
- `max_results` (not `maxResults`)
- `page_token` (not `pageToken`)
- `event_id` (not `eventId`)
- `calendar_ids` (not `calendarIds`)

Internally, these are mapped to the camelCase Google API parameters inside each handler.

## Testing Strategy

Each tool gets a co-located test file:
- `src/tools/list-calendars.test.ts`
- `src/tools/list-events.test.ts`
- `src/tools/get-event.test.ts`
- `src/tools/search-events.test.ts`
- `src/tools/get-freebusy.test.ts`

Tests mock the `calendar_v3.Calendar` methods and verify:
1. Correct Google API call parameters (calendarId, timeMin, singleEvents, etc.)
2. Response format matches expected shape
3. Default parameter values applied correctly
4. Pagination tokens passed through and returned
5. Empty results handled gracefully
6. Error handling via safeToolHandler (inherited from Phase 1)

Also update `src/utils/format.test.ts` for:
- `formatCalendar` with `accessRole`
- `buildPagination` helper

## Success Criteria (from ROADMAP.md)

1. `calendar_list_calendars` returns id, summary, primary flag, timezone, color, and accessRole
2. `calendar_list_events` returns events within a date range with timezone-aware start/end; recurring events expanded as individual instances
3. `calendar_get_event` returns full details including description, attendees with RSVP, recurrence, reminders
4. `calendar_search_events` returns events matching free-text query across summaries, descriptions, locations, attendee names
5. `calendar_get_freebusy` returns busy time blocks for one or more calendars

---

*Design spec for Phase 2: Read Tools*
*Approved: 2026-03-20*
