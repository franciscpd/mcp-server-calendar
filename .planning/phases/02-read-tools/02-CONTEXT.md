# Phase 2: Read Tools - Context

**Gathered:** 2026-03-20
**Status:** Ready for planning

<domain>
## Phase Boundary

All five read operations: list-calendars, list-events, get-event, search-events, get-freebusy. Users (AI agents) can retrieve any calendar data they need. No write operations — those are Phase 3.

</domain>

<decisions>
## Implementation Decisions

### Parameter Defaults
- `calendarId` defaults to `'primary'` for ALL read tools (list-events, get-event, search-events)
- `maxResults` defaults to `10` for list-events and search-events (agent can override up to 2500)
- `timeMin/timeMax` defaults to next 7 days for list-events (timeMin=now, timeMax=now+7d)
- `timeMin/timeMax` has NO default for search-events — searches all events past and future unless agent specifies
- `calendarIds` defaults to `['primary']` for get-freebusy

### Response Format
- list-events and search-events use `formatEvent` (compact: id, summary, start, end, location, description truncated 200 chars, attendeesCount, status, hangoutLink)
- get-event uses `formatEventDetail` (full: all compact fields + complete description, attendees with RSVP, recurrence, reminders)
- list-calendars uses `formatCalendar` with `accessRole` added (owner/reader/writer/freeBusyReader) — agent knows if it can write to that calendar
- get-freebusy uses `formatFreeBusy` (busy blocks per calendar, empty array for free calendars)
- All responses serialized with `JSON.stringify(result, null, 2)`

### Search Behavior
- search-events uses Google's `q` parameter for free-text search across summaries, descriptions, locations, attendee names
- Default scope: primary calendar only (agent can specify other calendarId)
- No time range default — searches all time unless agent provides timeMin/timeMax

### Pagination
- Expose pagination consistent with Gmail server pattern
- Accept `page_token` as optional input parameter on list-events and search-events (snake_case, consistent with Gmail)
- Return `next_page_token` and `has_more` in response alongside the data (snake_case)
- list-calendars and get-freebusy do not need pagination (bounded results)

### Recurring Events
- list-events and search-events use `singleEvents: true` — recurring events expanded into individual instances (READ-06)
- get-event returns the event as-is (may include recurrence rules)

### Timezone Handling
- All event responses include timezone-aware start/end times (READ-07)
- Start/end extracted via `formatEvent`/`formatEventDetail` which use `dateTime` (with timezone) or `date` (all-day)

### Claude's Discretion
- Exact Zod schemas for tool input validation
- Tool description text for MCP registration
- Internal implementation details of each tool handler
- Error message wording for tool-specific errors (within categorizeError patterns)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Architecture & Patterns
- `.planning/research/ARCHITECTURE.md` — System architecture, safeToolHandler pattern, tool registration via register.ts
- `.planning/research/STACK.md` — Technology stack, dependency versions

### Requirements
- `.planning/REQUIREMENTS.md` — READ-01 through READ-07 (all Phase 2 requirements)
- `.planning/PRD.md` — Tool specifications with parameter details

### Phase 1 Context
- `.planning/phases/01-foundation/01-CONTEXT.md` — Error handling decisions, date utilities, format utilities

### Reference Implementation
- `~/Projects/mcp-server-gmail/src/tools/read-emails.ts` — Tool implementation pattern with pagination (pageToken input, nextPageToken+hasMore output)
- `~/Projects/mcp-server-gmail/src/tools/format.ts` — `buildPagination()` helper pattern

### Pitfalls
- `.planning/research/PITFALLS.md` — Anti-patterns to avoid (N+1 API calls, stdout pollution, etc.)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/utils/format.ts` — `formatEvent`, `formatEventDetail`, `formatCalendar`, `formatFreeBusy` already implemented and tested
- `src/utils/errors.ts` — `safeToolHandler`, `toolError`, `categorizeError` ready to wrap all handlers
- `src/utils/date.ts` — `validateDateInput`, `buildEventDateTime`, `isAllDay` for parameter validation
- `src/tools/register.ts` — Empty skeleton, ready to receive tool registrations

### Established Patterns
- One file per tool in `src/tools/`
- `register.ts` aggregates all tool registrations: `registerTools(server, calendar)`
- Every tool handler wrapped in `safeToolHandler(async () => { ... })`
- `categorizeError` maps GaxiosError status codes to friendly messages with resource IDs

### Integration Points
- `src/tools/register.ts` — Add imports and registration calls for each new tool
- `src/server.ts` — No changes needed (already calls registerTools)
- `src/utils/format.ts` — Add `accessRole` to `formatCalendar`, add `buildPagination` helper

</code_context>

<specifics>
## Specific Ideas

- Pagination pattern must match Gmail server: `page_token` input, `next_page_token` + `has_more` in response (snake_case)
- formatCalendar needs `accessRole` field added (not in current implementation)
- Need a `buildPagination` helper in format.ts (mirroring Gmail's pattern)

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 02-read-tools*
*Context gathered: 2026-03-20*
