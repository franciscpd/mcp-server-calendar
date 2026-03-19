# Pitfalls Research

**Domain:** Google Calendar MCP Server (TypeScript/Node.js, googleapis, MCP SDK)
**Researched:** 2026-03-19
**Confidence:** HIGH (most pitfalls verified against official Google documentation and real GitHub issues)

---

## Critical Pitfalls

### Pitfall 1: stdout Pollution Breaks the Entire MCP Server

**What goes wrong:**
Any `console.log`, startup banner, or debug output written to stdout before or during server operation corrupts the JSON-RPC message stream. The MCP client receives invalid framing, fails to parse messages, and reports `-32000` errors or silently drops tools. The server appears to start but every tool call fails.

**Why it happens:**
The MCP stdio transport uses stdout exclusively for JSON-RPC messages delimited by newlines. Developers copy startup patterns from regular Node.js CLIs or import libraries that print to stdout (e.g., a noisy `googleapis` debug mode). Early validation code or startup logs like `"Server starting..."` are written to stdout before the transport is initialized.

**How to avoid:**
- Never call `console.log` anywhere in the server — use `console.error` for all logging (stderr is safe and ignored by the MCP client)
- Redirect or suppress any library output that targets stdout
- On startup validation failures, write the error message to `process.stderr` then call `process.exit(1)`
- Use `process.stderr.write()` for any diagnostic output during the handshake phase

**Warning signs:**
- Claude Desktop shows "tools not available" even though the server process starts
- `-32000` errors in MCP client logs
- Works fine in isolation but breaks when connected to a real client
- Any `console.log` call in `src/index.ts` or `src/auth.ts`

**Phase to address:** Core infrastructure / auth phase (Phase 1). Must be enforced as a hard rule before any tool implementation begins.

---

### Pitfall 2: All-Day Event End Date Is Exclusive (Off-by-One)

**What goes wrong:**
Creating a single-day all-day event with `start.date = "2026-03-20"` and `end.date = "2026-03-20"` results in an invalid event. Setting `end.date = "2026-03-25"` for an event intended to end on March 24 displays as ending on March 24 in Calendar UI — but the intent was March 25. Users see events spanning one fewer day than intended.

**Why it happens:**
The Google Calendar API uses an exclusive end date for all-day events. The end date is the day the event stops — at midnight. So a 5-day event from March 20–24 must have `end.date = "2026-03-25"`. This convention is counterintuitive when compared to how all-day events are displayed in the UI.

**How to avoid:**
- Document the exclusive-end-date rule explicitly in `src/utils/date.ts`
- For single-day all-day events: `end.date` = `start.date` + 1 day
- For multi-day all-day events: `end.date` = last visible day + 1 day
- Add a helper function `toAllDayEndDate(date: string): string` that handles the offset
- Write a dedicated unit test: "single-day all-day event has end date = start + 1"

**Warning signs:**
- All-day events appearing one day short in Google Calendar UI
- Tests that create all-day events on March 20 and verify end as March 20 (wrong)
- The PRD example shows `"2026-03-20"` for both start and end in documentation

**Phase to address:** Event creation / date utilities phase. The `src/utils/date.ts` module must encode this rule and be tested before `create-event` or `update-event` tools are built.

---

### Pitfall 3: Mixing `date` and `dateTime` in Event Start/End

**What goes wrong:**
Sending `start.date = "2026-03-20"` with `end.dateTime = "2026-03-20T18:00:00Z"` causes a 400 error from the API. The event is rejected entirely. Conversely, detecting whether an existing event is all-day or timed requires checking which field is populated — reading `event.start.dateTime` on an all-day event returns `undefined`, not an empty string.

**Why it happens:**
The Google Calendar API requires that both `start` and `end` use the same field type: either both use `date` (all-day) or both use `dateTime` (timed). LLMs passing natural language dates to the tool may produce inconsistent formats. Input parsing code that normalizes dates can accidentally mix types.

**How to avoid:**
- Detect event type from input: if the value matches `YYYY-MM-DD` (no time component), use `date`; if it includes a time, use `dateTime`
- Apply the same detection to both `start` and `end` — they must match
- In `src/utils/date.ts`, implement `parseEventDate(value: string): { date?: string; dateTime?: string; timeZone?: string }` that enforces consistency
- Validate that both start and end resolve to the same type before calling the API

**Warning signs:**
- 400 errors on `create-event` with mixed date formats
- `event.start.dateTime` returning `undefined` in `update-event` when event is all-day
- AI agents passing `"tomorrow"` or `"2026-03-20"` for start but an ISO string for end

**Phase to address:** Date utilities phase (before any event write tools). Unit tests must cover all-day-only, timed-only, and mixed (error case) inputs.

---

### Pitfall 4: Timezone Handling — IANA IDs Required, Not UTC Offsets

**What goes wrong:**
Specifying `timeZone: "-03:00"` or `timeZone: "UTC-3"` in event creation fails or produces DST errors. An event created as `"2026-11-01T14:00:00-03:00"` will be stored correctly in absolute time, but if the `timeZone` field says `"-03:00"` instead of `"America/Sao_Paulo"`, the event will display incorrectly when DST shifts the offset.

**Why it happens:**
The Google Calendar API requires IANA timezone IDs (e.g., `"America/New_York"`, `"Europe/London"`) for the `timeZone` field. UTC offsets are not valid IANA IDs. Developers conflate the offset in the RFC3339 timestamp (which is the absolute time anchor) with the `timeZone` field (which governs recurring event expansion and display).

**How to avoid:**
- Reject any `timeZone` value that looks like a UTC offset (`/^[+-]\d{2}:\d{2}$/`)
- Default to `"UTC"` if no timezone is provided, and document that callers should pass an IANA ID
- For the `calendar_create_event` tool, accept an optional `timeZone` parameter and validate it against a known IANA ID pattern or pass it through as-is with a warning
- The UTC offset in the RFC3339 timestamp (e.g., `"2026-03-20T14:00:00-03:00"`) is sufficient for absolute time; `timeZone` is optional for single events but required for recurring events

**Warning signs:**
- Events displaying at the wrong time after DST transitions
- API rejecting the `timeZone` field with a 400 error
- AI agents passing `-03:00` as the timezone based on the offset in the ISO string

**Phase to address:** Date utilities phase. Document the IANA requirement and validate in the input parsing layer.

---

### Pitfall 5: Attendee Invitations Not Sent Without Explicit `sendUpdates: "all"`

**What goes wrong:**
Creating or updating an event with attendees but without `sendUpdates: "all"` results in attendees being added to the event data internally, but they receive no email invitation. External Gmail addresses (outside Google Workspace) only receive notifications when `sendUpdates` is explicitly set to `"all"`. The default is `"none"` — no notifications sent.

**Why it happens:**
The `sendUpdates` parameter defaults to `"none"` in the Google Calendar API, which was changed from a previous default of `"all"`. Developers assume that adding attendees to the event body automatically triggers invitations.

**How to avoid:**
- Always pass `sendUpdates: "all"` in `create-event` and `update-event` when `attendees` is specified
- For `delete-event` when the event has attendees, also pass `sendUpdates: "all"` to send cancellation emails
- Consider making `sendUpdates` an explicit tool parameter so AI agents can control notification behavior
- The PRD states "Google sends invitation emails automatically" — this requires `sendUpdates: "all"` to be hardcoded in the implementation

**Warning signs:**
- Attendees added to calendar events but reporting they never received an invitation email
- Tests mocking the Google API that don't assert `sendUpdates` in the request parameters

**Phase to address:** Event write tools phase (create-event, update-event, delete-event). Assert in unit tests that `sendUpdates` is passed correctly.

---

### Pitfall 6: OAuth Refresh Token Expires in 7 Days When App Is in "Testing" Mode

**What goes wrong:**
A refresh token obtained while the Google Cloud project's OAuth consent screen is in "Testing" publishing status expires after exactly 7 days. The MCP server starts returning 401 errors after a week, which is confusing and appears to be a token revocation rather than an expiry.

**Why it happens:**
Google enforces a 7-day maximum refresh token lifetime for apps in "Testing" mode to protect users from unverified apps having persistent access. This affects any refresh token generated via OAuth Playground or manual flows while the consent screen is still in testing status.

**How to avoid:**
- Publish the OAuth consent screen to "Production" status in Google Cloud Console before generating the final refresh token for deployment
- Document this requirement prominently in the README under setup instructions
- The startup credential validation will catch the 401 on day 8, so the fail-fast pattern works — the error message should explain the 7-day expiry possibility
- For development: regenerate the token weekly, or switch to "Production" status (even for internal use)

**Warning signs:**
- `invalid_grant` errors exactly 7 days after token generation
- Credentials that work perfectly for a week then fail suddenly
- Users setting up from README who got their token from OAuth Playground while the app was in Testing mode

**Phase to address:** Auth phase and README. Must be documented explicitly in setup instructions.

---

### Pitfall 7: `singleEvents: false` Returns Recurring Event Masters Instead of Instances

**What goes wrong:**
`calendar_list_events` returns a single recurring event entry (the master) instead of individual occurrences. A user asking "show me my meetings this week" sees one item for a daily standup rather than 5. The event's `start` and `end` fields contain recurrence rule data, not actual instance times — causing display and parsing failures.

**Why it happens:**
The `singleEvents` parameter defaults to `false` in the Google Calendar API. When `false`, recurring events are returned as a single resource with RRULE in the `recurrence` field, not as individual instances. Most use cases for an AI calendar agent require actual instances.

**How to avoid:**
- Always pass `singleEvents: true` in `calendar_list_events` and `calendar_search_events`
- When `singleEvents: true` is set, also pass `orderBy: "startTime"` (required when singleEvents is true — will error without it)
- Document in tool description that recurring event master editing is out of scope for v1

**Warning signs:**
- `list_events` returning fewer results than expected for a busy calendar
- Events with `recurrence` arrays in start/end fields
- Missing the `orderBy` parameter causing a 400 error when `singleEvents: true`

**Phase to address:** Event list/search tools phase. Set both parameters together as a constant pair.

---

### Pitfall 8: `update-event` Using PUT Overwrites Fields Not Included in Request

**What goes wrong:**
Calling the events.update (PUT) endpoint with only `{ summary: "New Title" }` clears all other event fields: attendees, description, location, recurrence, reminders. The event is overwritten with only the fields provided.

**Why it happens:**
The Google Calendar API `events.update` method uses HTTP PUT semantics — the request body replaces the entire event resource. Partial updates require either `events.patch` (PATCH semantics) or a GET-then-PUT pattern. Many developers assume update = merge.

**How to avoid:**
- Use `events.patch` for partial updates — it supports merge semantics where unspecified fields are unchanged
- Note: `events.patch` has a higher quota cost (3 units vs 1) — acceptable for this use case
- The PRD explicitly requires partial update behavior — this must be implemented as PATCH, not PUT
- In the MCP tool implementation, map `calendar_update_event` to `calendar.events.patch()`
- For array fields (attendees), PATCH still replaces the entire array if specified — document this

**Warning signs:**
- Event attendees disappearing after an update that only changed the title
- Event description cleared when only updating the time
- Using `calendar.events.update()` instead of `calendar.events.patch()` in `src/tools/update-event.ts`

**Phase to address:** Event update tool phase. Explicitly use `.patch()` not `.update()` in implementation.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Skip `sendUpdates` parameter validation in tests | Faster test writing | Silent invitation failures in production — attendees not notified | Never |
| Hardcode `timeZone: "UTC"` for all events | Simpler date handling | Events display at wrong times for non-UTC users | Never for production, OK for dev testing |
| Use `events.update` (PUT) instead of `events.patch` | Simpler API call | Overwrites attendees/description on partial updates | Never — PRD requires partial update |
| Skip pagination handling for list operations | Simpler code | `maxResults` capped at 2500; beyond that requires nextPageToken | Acceptable for v1 given default 10 result limit |
| Omit `singleEvents: true` | Less to remember | Returns RRULE masters, not event instances | Never |
| Use `console.log` for debug output | Easier development | Breaks stdio JSON-RPC stream | Never — always use `console.error` |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Google Calendar API v3 | Using `events.update` for partial updates | Use `events.patch` — it preserves unspecified fields |
| Google Calendar API v3 | Not passing `sendUpdates: "all"` with attendees | Always include `sendUpdates` query param on insert/update/delete |
| Google Calendar API v3 | Setting `end.date` = `start.date` for single-day all-day event | Set `end.date` = `start.date` + 1 (exclusive end) |
| Google Calendar API v3 | Using UTC offsets in `timeZone` field | Use IANA timezone IDs only (e.g., `"America/New_York"`) |
| Google Calendar API v3 | Omitting `singleEvents: true` | Always set alongside `orderBy: "startTime"` |
| Google Calendar API v3 | Not validating credentials on startup | Run a lightweight `calendarList.list()` call to fail fast |
| googleapis npm client | Not handling token `tokens` event | Set up `oauth2Client.on('tokens', ...)` even if not storing; ensures refresh works |
| MCP SDK stdio transport | Writing to stdout (console.log) | All output must go to stderr |
| MCP SDK | Throwing exceptions from tool handlers | Return `{ isError: true, content: [...] }` — exceptions crash the server |
| OAuth2 testing mode | Generating refresh tokens while in "Testing" status | Set OAuth consent screen to "Production" before generating production tokens |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| No pagination — fetching all events at once | Slow response for calendars with many events | Default `maxResults: 10`, use pagination only if explicitly requested | At ~250+ events in range |
| Startup credential validation on every request | Slow first response after server idle | Validate once at startup, reuse the auth client | N/A for MCP stdio (single startup) |
| Fetching full event on `list_events` | Large response payload, slow tool output | Return summary fields only in list; use `get_event` for full details | At 10+ events per response |
| No `fields` parameter to reduce response size | Large API payloads | Use `fields` projection for list operations | At high frequency use (multi-tenant) |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Logging refresh token in error messages | Token leaked to stderr/logs, captured by client | Never log env var values — log `"GOOGLE_CALENDAR_REFRESH_TOKEN: present"` not the value |
| Passing raw Google API error messages to MCP tool result | Internal API details exposed to LLM/user | Wrap Google errors in friendly messages; log details to stderr |
| Accepting calendarId from AI agent without validation | Agent could access any calendar, not just "primary" | Accept calendarId but ensure it belongs to the authenticated user (Google API enforces this) |
| Storing tokens in files during multi-tenant use | Cross-user token contamination | Env-vars-only pattern (already in PRD) is correct — never write tokens to disk |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Returning raw event IDs without context | AI agent cannot identify which event to reference in follow-up | Include `id`, `summary`, and `start` in all list responses |
| Truncating description at a fixed character count without indicator | AI agent thinks it has full description but is missing context | Append `"... [truncated]"` when truncating, and note full description available via `get_event` |
| Not returning the event's `htmlLink` | User cannot open event in browser | Include `htmlLink` in create/update responses |
| Ambiguous timezone in list responses | AI agent displays times without timezone context | Always include `timeZone` or the UTC offset in formatted event output |
| Returning busy slots as UTC only in freebusy | AI agent cannot interpret times for user's timezone | Format freebusy response with the requested timezone context |

---

## "Looks Done But Isn't" Checklist

- [ ] **All-day event creation:** Verify `end.date` is `start.date + 1` — not equal to start date
- [ ] **Attendee invitations:** Verify `sendUpdates: "all"` is in the API call params, not just the request body
- [ ] **Partial update:** Verify `events.patch()` is called, not `events.update()` — check the method name in source
- [ ] **stdout cleanliness:** Verify zero `console.log` calls exist (use `console.error` only)
- [ ] **Recurring events in list:** Verify `singleEvents: true` AND `orderBy: "startTime"` are both set
- [ ] **Token expiry handling:** Verify `invalid_grant` errors produce a clear message about re-authorizing, not a raw stack trace
- [ ] **Startup validation:** Verify server exits with code 1 (not 0) on invalid credentials
- [ ] **MCP error format:** Verify tool errors return `{ isError: true, content: [{ type: "text", text: "..." }] }`, not thrown exceptions
- [ ] **OAuth consent screen:** Verify README instructs users to set consent screen to "Production" before generating refresh token
- [ ] **timeZone field:** Verify `timeZone` accepts/validates IANA IDs, not UTC offsets

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| stdout pollution discovered after client integration | LOW | Add `console.error` lint rule, replace all `console.log` calls |
| All-day events off by one in production data | MEDIUM | Audit existing events created via tool, document fix in changelog, update utility function |
| Missing `sendUpdates` — attendees not notified | HIGH | Users must re-send invitations manually; add parameter immediately and re-deploy |
| OAuth token expired (7-day testing mode) | LOW | Regenerate token with consent screen in Production status |
| PUT overwrote event attendees | HIGH | No recovery without backup; user must re-add attendees manually |
| singleEvents missing — wrong events returned | LOW | Add parameter, re-deploy; no data loss |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| stdout pollution | Phase 1: Core infrastructure / auth | `grep -r "console\.log" src/` returns zero results |
| All-day end date exclusive | Phase 2: Date utilities | Unit test: single-day event has `end.date = start + 1` |
| Mixing date/dateTime types | Phase 2: Date utilities | Unit test: mixed types produce validation error |
| IANA timezone requirement | Phase 2: Date utilities | Unit test: UTC offset rejected, IANA ID accepted |
| Missing `sendUpdates` | Phase 3: Event write tools | Unit test asserts `sendUpdates: "all"` in API call |
| 7-day token expiry | Phase 1: Auth + README | README includes production consent screen step |
| singleEvents default | Phase 3: Event read tools | Integration test verifies recurring event appears as instances |
| PUT vs PATCH for update | Phase 3: Event write tools | Source review: `events.patch()` not `events.update()` |
| MCP error format | All tool phases | Unit tests verify `isError: true` response structure |

---

## Sources

- [Google Calendar API v3 Events Reference](https://developers.google.com/workspace/calendar/api/v3/reference/events) — official, HIGH confidence
- [Google Calendar API Events Concepts](https://developers.google.com/workspace/calendar/api/concepts/events-calendars) — official, HIGH confidence
- [Google Calendar API Handle Errors](https://developers.google.com/workspace/calendar/api/guides/errors) — official, HIGH confidence
- [Google Calendar API Quota Management](https://developers.google.com/workspace/calendar/api/guides/quota) — official, HIGH confidence
- [Google Calendar API Inviting Attendees](https://developers.google.com/workspace/calendar/api/concepts/inviting-attendees-to-events) — official, HIGH confidence
- [Google Calendar API events.patch](https://developers.google.com/workspace/calendar/api/v3/reference/events/patch) — official, HIGH confidence
- [Google Calendar API Freebusy Query](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query) — official, HIGH confidence
- [MCP Transports Specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) — official MCP spec, HIGH confidence
- [MCP Tools Documentation](https://modelcontextprotocol.io/docs/concepts/tools) — official MCP spec, HIGH confidence
- [OAuth 2.0 for Google APIs](https://developers.google.com/identity/protocols/oauth2) — official Google, HIGH confidence
- [Google OAuth2 Testing Mode 7-day Expiry](https://support.google.com/cloud/answer/15549945) — official Google, HIGH confidence
- [googleapis Node.js Client](https://github.com/googleapis/google-api-nodejs-client) — official, HIGH confidence
- [sendUpdates missing - Flowise Issue #5222](https://github.com/FlowiseAI/Flowise/issues/5222) — real-world bug report, MEDIUM confidence
- [Refresh Token Expiry - freeCodeCamp Issue #1885](https://github.com/freeCodeCamp/chapter/issues/1885) — real-world bug report, MEDIUM confidence
- [Google Calendar Timezone Issue - googleapis/google-api-php-client #2468](https://github.com/googleapis/google-api-php-client/issues/2468) — community report, MEDIUM confidence
- [Error Handling in MCP TypeScript SDK](https://dev.to/yigit-konur/error-handling-in-mcp-typescript-sdk-2ol7) — community, MEDIUM confidence
- [MCP Error Handling Best Practices - MCPcat](https://mcpcat.io/guides/error-handling-custom-mcp-servers/) — community, MEDIUM confidence

---
*Pitfalls research for: Google Calendar MCP Server (TypeScript, googleapis, @modelcontextprotocol/sdk)*
*Researched: 2026-03-19*
