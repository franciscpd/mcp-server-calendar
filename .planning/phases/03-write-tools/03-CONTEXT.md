# Phase 3: Write Tools - Context

**Gathered:** 2026-03-20
**Status:** Ready for planning

<domain>
## Phase Boundary

Create, modify, and delete calendar events with correct attendee notifications and partial-update (patch) semantics. Three tools: `calendar_create_event`, `calendar_update_event`, `calendar_delete_event`. No read operations — those are Phase 2 (complete).

</domain>

<decisions>
## Implementation Decisions

### Attendee Format
- Attendees specified as a simple array of email strings: `["alice@co.com", "bob@co.com"]`
- Internally mapped to Google's `[{email: "..."}]` format before API call
- No object format — keep it simple for AI agents

### Notification Control
- `send_notifications` optional boolean parameter on create, update, and delete (default: `true`)
- When `true`: `sendUpdates: 'all'` — Google sends invitation/cancellation emails
- When `false`: `sendUpdates: 'none'` — silent operation, no emails sent
- Aligns with WRIT-05 while giving agents flexibility

### Response Format
- `calendar_create_event` returns `formatEventDetail` (full event with attendees, reminders, hangoutLink, etc.)
- `calendar_update_event` returns `formatEventDetail` (full updated event — agent sees result of patch)
- `calendar_delete_event` returns confirmation object: `{ deleted: true, event_id: "...", summary: "..." }`
  - Delete fetches event summary before deletion (1 extra API call) for meaningful confirmation

### Create Event Fields
- **Required:** `summary` (string), `start` (ISO 8601), `end` (ISO 8601)
- **Optional basics:** `description` (string), `location` (string), `attendees` (string[])
- **Optional extras:**
  - `recurrence` (string[]) — RRULE strings for recurring events, e.g. `["RRULE:FREQ=WEEKLY;COUNT=10"]`
  - `timezone` (string) — IANA timezone for the event (e.g. `"America/Sao_Paulo"`)
  - `reminders` (object[]) — Override reminders, e.g. `[{method: "popup", minutes: 10}]`
  - `visibility` (string) — `"default"`, `"public"`, `"private"`, `"confidential"`
  - `color_id` (string) — Google Calendar color ID
- `calendar_id` defaults to `'primary'` (consistent with read tools)
- `send_notifications` defaults to `true`

### Update Event Fields
- Same optional fields as create — any field that can be created can be updated
- Uses `events.patch` — only specified fields are changed, omitted fields remain unchanged (WRIT-03)
- **Required:** `event_id` (string)
- All other fields optional — agent sends only what changed

### Delete Event Fields
- **Required:** `event_id` (string)
- **Optional:** `calendar_id` (default `'primary'`), `send_notifications` (default `true`)

### All-Day Events
- Detected by date format: `"2026-03-25"` (no 'T') = all-day
- End date auto-calculated as start + 1 day if not provided (exclusive-end encoding, via `calculateAllDayEnd`)
- Uses existing `buildEventDateTime` from `date.ts`

### Input Validation (Local)
- **Dates:** Validate format locally via `validateDateInput` (already implemented). Reject invalid formats before API call.
- **Emails:** Validate email format locally (basic regex: contains `@` and `.`). Reject malformed before API call.
- **Summary:** Validate non-empty string. Reject blank summaries.
- **Start < End:** Validate that start is before end for timed events. Reject inverted ranges.
- **Dates in past:** Allowed — agents may have valid reasons to log past events.
- **Other fields:** Delegate to Google API, handle via `categorizeError`.

### Claude's Discretion
- Exact Zod schemas for all parameters
- Tool description text for MCP registration
- Email validation regex specifics
- Exact reminders/recurrence Zod schema structure
- How to structure the delete pre-fetch (get event summary before delete)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` — WRIT-01 through WRIT-05 (all Phase 3 requirements)
- `.planning/PRD.md` — Tool specifications, parameter details

### Architecture & Patterns
- `.planning/research/ARCHITECTURE.md` — System architecture, safeToolHandler pattern, tool registration
- `.planning/research/STACK.md` — Technology stack, dependency versions

### Phase Context
- `.planning/phases/01-foundation/01-CONTEXT.md` — Error handling decisions, date utilities, format utilities, logger
- `.planning/phases/02-read-tools/02-CONTEXT.md` — Response format patterns, pagination, snake_case conventions

### Existing Code (reuse)
- `src/utils/date.ts` — `validateDateInput`, `buildEventDateTime`, `isAllDay`, `calculateAllDayEnd`
- `src/utils/format.ts` — `formatEventDetail` for create/update responses
- `src/utils/errors.ts` — `safeToolHandler`, `toolError`, `categorizeError`
- `src/tools/register.ts` — Add new tool registrations here

### Reference Implementation
- `~/Projects/mcp-server-gmail/src/tools/send-email.ts` — Write tool pattern (Gmail equivalent)
- `~/Projects/mcp-server-gmail/src/tools/reply-email.ts` — Write tool with reply semantics

### Pitfalls
- `.planning/research/PITFALLS.md` — Anti-patterns to avoid
- STATE.md blocker: "events.patch costs 3 quota units vs PUT's 1 — acceptable for v1, monitor in production"

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/utils/date.ts` — All date validation and formatting already implemented and tested
- `src/utils/format.ts` — `formatEventDetail` ready for create/update responses
- `src/utils/errors.ts` — `safeToolHandler` + `categorizeError` wraps all handlers
- `src/tools/test-helpers.ts` — `createMockServer()` shared test helper

### Established Patterns
- One file per tool in `src/tools/` with co-located test file
- `register.ts` aggregates all tool registrations
- Every handler wrapped in `safeToolHandler(async () => { ... })`
- snake_case params mapped to camelCase Google API internally
- Tests mock `googleapis` and use `createMockServer()` helper

### Integration Points
- `src/tools/register.ts` — Add imports for create-event, update-event, delete-event
- `src/server.ts` — No changes needed (already calls registerTools)
- `src/utils/date.ts` — Used by create/update for date validation and formatting

</code_context>

<specifics>
## Specific Ideas

- Attendees as simple email strings — AI agents should not need to construct objects
- Delete should confirm what was deleted (fetch summary before delete) for agent clarity
- All fields available on create are also available on update (patch semantics)
- send_notifications gives agents control over silent vs notified operations

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 03-write-tools*
*Context gathered: 2026-03-20*
