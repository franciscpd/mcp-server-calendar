# Phase 3: Write Tools — Design Spec

**Date:** 2026-03-20
**Approach:** A — Three independent files + shared validation module
**Status:** Approved

## Overview

Implement 3 write tools for Google Calendar: create-event, update-event, delete-event. Each tool lives in its own file following the existing read tools pattern. Shared validation (email, time range, summary) extracted to `src/utils/validation.ts`. All tools use `safeToolHandler`, snake_case params mapped to camelCase Google API internally.

## File Map

### New Files

| File | Responsibility |
|------|----------------|
| `src/utils/validation.ts` | `validateEmail()`, `validateTimeRange()`, `validateNotEmpty()` |
| `src/utils/validation.test.ts` | Validation unit tests |
| `src/tools/create-event.ts` | `calendar_create_event` — create timed and all-day events |
| `src/tools/create-event.test.ts` | Create event tests |
| `src/tools/update-event.ts` | `calendar_update_event` — partial update via events.patch |
| `src/tools/update-event.test.ts` | Update event tests |
| `src/tools/delete-event.ts` | `calendar_delete_event` — delete with pre-fetch confirmation |
| `src/tools/delete-event.test.ts` | Delete event tests |

### Modified Files

| File | Changes |
|------|---------|
| `src/tools/register.ts` | Import and register all 3 write tools |

## Tool Designs

### 1. `calendar_create_event`

**File:** `src/tools/create-event.ts`
**API:** `calendar.events.insert()`

**Tool params (snake_case):**

| Param | Type | Default | Required | Description |
|-------|------|---------|----------|-------------|
| `calendar_id` | string | `'primary'` | No | Calendar to create event in |
| `summary` | string | — | Yes | Event title (non-empty) |
| `start` | string | — | Yes | ISO 8601: `"2026-03-25"` (all-day) or `"2026-03-25T14:00:00-03:00"` (timed) |
| `end` | string | — | No | ISO 8601 end time. For all-day: auto-calculated as start+1 day if omitted |
| `description` | string | — | No | Event description |
| `location` | string | — | No | Event location |
| `attendees` | string[] | — | No | Email addresses: `["alice@co.com", "bob@co.com"]` |
| `recurrence` | string[] | — | No | RRULE strings: `["RRULE:FREQ=WEEKLY;COUNT=10"]` |
| `timezone` | string | — | No | IANA timezone: `"America/Sao_Paulo"` |
| `reminders` | object[] | — | No | Override reminders: `[{method: "popup", minutes: 10}]` |
| `visibility` | string | — | No | `"default"`, `"public"`, `"private"`, `"confidential"` |
| `color_id` | string | — | No | Google Calendar color ID |
| `send_notifications` | boolean | `true` | No | Send invitation emails to attendees |

**Handler flow:**
1. Validate: `validateNotEmpty(summary)`, `validateDateInput(start)`, `validateDateInput(end)` if provided
2. If both timed: `validateTimeRange(start, end)`
3. For each attendee: `validateEmail(email)`
4. If all-day and no `end`: `end = calculateAllDayEnd(start)`
5. Build start/end with `buildEventDateTime()`
6. Map attendees: `string[]` → `[{email: "..."}]`
7. Build requestBody with all provided fields
8. `calendar.events.insert({ calendarId, sendUpdates: send_notifications ? 'all' : 'none', requestBody })`
9. Return `formatEventDetail(response.data)`

**Response shape:** `FormattedEventDetail` (full event with attendees, reminders, hangoutLink, etc.)

### 2. `calendar_update_event`

**File:** `src/tools/update-event.ts`
**API:** `calendar.events.patch()`

**Tool params:** Same optional fields as create + required `event_id`. No field is required except `event_id`.

| Param | Type | Default | Required | Description |
|-------|------|---------|----------|-------------|
| `calendar_id` | string | `'primary'` | No | Calendar containing the event |
| `event_id` | string | — | Yes | Event ID to update |
| `summary` | string | — | No | New event title |
| `start` | string | — | No | New start time |
| `end` | string | — | No | New end time |
| `description` | string | — | No | New description |
| `location` | string | — | No | New location |
| `attendees` | string[] | — | No | Replace attendee list |
| `recurrence` | string[] | — | No | Replace recurrence rules |
| `timezone` | string | — | No | New timezone |
| `reminders` | object[] | — | No | Replace reminders |
| `visibility` | string | — | No | New visibility |
| `color_id` | string | — | No | New color |
| `send_notifications` | boolean | `true` | No | Send update emails |

**Handler flow:**
1. Validate only provided fields (same rules as create)
2. Build requestBody with ONLY provided fields (omitted = unchanged)
3. `calendar.events.patch({ calendarId, eventId, sendUpdates, requestBody })`
4. Return `formatEventDetail(response.data)`

**Key behavior:** Uses `events.patch` NOT `events.update`. Only specified fields change. Costs 3 quota units (acceptable for v1 per STATE.md).

### 3. `calendar_delete_event`

**File:** `src/tools/delete-event.ts`
**API:** `calendar.events.get()` + `calendar.events.delete()`

**Tool params:**

| Param | Type | Default | Required | Description |
|-------|------|---------|----------|-------------|
| `calendar_id` | string | `'primary'` | No | Calendar containing the event |
| `event_id` | string | — | Yes | Event ID to delete |
| `send_notifications` | boolean | `true` | No | Send cancellation emails |

**Handler flow:**
1. Pre-fetch: `calendar.events.get({ calendarId, eventId })` to get event summary
2. If get fails (404): return friendly error "Event not found"
3. `calendar.events.delete({ calendarId, eventId, sendUpdates })`
4. Return `{ deleted: true, event_id, summary }`

**Response shape:**
```typescript
{ deleted: true, event_id: string, summary: string }
```

## Shared Validation Module

### `src/utils/validation.ts`

```typescript
// Validates basic email format (contains @ and domain with .)
validateEmail(email: string): void
  → throws "Invalid email address: 'bad-input'"

// Validates start is before end (timed events only, not all-day)
validateTimeRange(start: string, end: string): void
  → throws "Event start must be before end: start='...' end='...'"

// Validates string is not empty or whitespace-only
validateNotEmpty(value: string, field: string): void
  → throws "Field 'summary' cannot be empty"
```

All validation functions throw Error on failure. `safeToolHandler` catches these and returns `toolError(message)`.

## Notification Control

- `send_notifications` parameter on all 3 tools (default: `true`)
- Mapped to Google API: `true` → `sendUpdates: 'all'`, `false` → `sendUpdates: 'none'`
- Aligns with WRIT-05 while giving agents flexibility for silent operations

## Attendee Handling

- Input: simple email array `["alice@co.com", "bob@co.com"]`
- Internal mapping: `emails.map(email => ({ email }))`
- Google sends invitations automatically when `sendUpdates: 'all'`
- On update: attendees array replaces the full attendee list (Google API behavior)

## All-Day Event Handling

- Detection: `isAllDay(start)` — string without 'T' = all-day
- End date: if all-day and no `end` provided, auto-calculate via `calculateAllDayEnd(start)` (start + 1 day, exclusive-end encoding)
- Uses `buildEventDateTime()` which returns `{ date: "..." }` for all-day, `{ dateTime: "..." }` for timed

## Testing Strategy

Each tool gets co-located tests. Mock `googleapis`, use `createMockServer()` from `test-helpers.ts`.

### `validation.test.ts`
- `validateEmail`: accepts valid emails, rejects malformed
- `validateTimeRange`: accepts start < end, rejects start >= end
- `validateNotEmpty`: accepts non-empty, rejects empty/whitespace

### `create-event.test.ts`
- Registers the tool correctly
- Creates timed event with all fields → verifies `events.insert` params
- Creates all-day event without end → verifies end auto-calculated
- Maps attendees `string[]` → `[{email}]`
- Rejects invalid email before API call
- Rejects empty summary before API call
- Returns `formatEventDetail` of created event
- `send_notifications: false` → `sendUpdates: 'none'`

### `update-event.test.ts`
- Uses `events.patch` (not `events.update`)
- Sends only provided fields (omitted fields NOT in requestBody)
- Validates provided fields before API call
- Returns updated event via `formatEventDetail`

### `delete-event.test.ts`
- Pre-fetches via `events.get` before deleting
- Returns `{ deleted: true, event_id, summary }`
- `send_notifications: true` → `sendUpdates: 'all'`
- Event not found (404 on get) → friendly error, no delete attempt

## register.ts Changes

```typescript
import { registerCreateEvent } from './create-event.js';
import { registerUpdateEvent } from './update-event.js';
import { registerDeleteEvent } from './delete-event.js';

// Add to registerTools():
registerCreateEvent(server, calendar);
registerUpdateEvent(server, calendar);
registerDeleteEvent(server, calendar);
```

## Success Criteria (from ROADMAP.md)

1. `calendar_create_event` creates timed events with summary, start, end, description, location, attendees; Google sends invitations (WRIT-01, WRIT-05)
2. `calendar_create_event` creates all-day events with correct exclusive end-date encoding (WRIT-02)
3. `calendar_update_event` with partial fields changes only those fields (events.patch semantics) (WRIT-03)
4. `calendar_delete_event` removes event and Google sends cancellation emails (WRIT-04, WRIT-05)

---

*Design spec for Phase 3: Write Tools*
*Approved: 2026-03-20*
