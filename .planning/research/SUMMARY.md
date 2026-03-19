# Project Research Summary

**Project:** mcp-server-calendar (@franciscpd/calendar-mcp-server)
**Domain:** Google Calendar MCP Server — TypeScript/Node.js, STDIO transport
**Researched:** 2026-03-19
**Confidence:** HIGH

## Executive Summary

This is a Google Calendar MCP server that exposes calendar read/write operations as structured tools consumable by AI agents via the Model Context Protocol. The established approach — validated against the sibling Gmail MCP server and a dozen ecosystem implementations — is a thin TypeScript/Node.js process that wraps the `googleapis` client in a `McpServer` instance communicating over STDIO. The architecture is intentionally minimal: no database, no HTTP server, no persistent state. Each process instance is single-user; multi-tenant use (Schico) is achieved by the caller spawning one process per user with per-user credentials injected via environment variables.

The recommended implementation mirrors the Gmail MCP server structure exactly: `auth/` for credential lifecycle, `tools/` with one file per tool, `utils/` for shared helpers, and `server.ts` as the wiring layer. Eight core tools cover complete CRUD plus search and availability querying, which matches or exceeds all major ecosystem competitors. The primary differentiator over the dominant competitor (nspady/google-calendar-mcp, 364 stars) is the env-var-only credential model that enables multi-tenant programmatic injection — no filesystem JSON credential files. A secondary differentiator is committing to greater-than-90% test coverage, which is rare in the ecosystem.

The critical risks are not architectural but implementation-level: the Google Calendar API has several non-obvious behaviors (exclusive all-day end dates, mandatory `sendUpdates` for invitations, required `singleEvents`+`orderBy` pair, `events.patch` vs `events.update` distinction) that will silently produce wrong results if not specifically addressed. The MCP STDIO transport imposes a hard constraint: any byte written to stdout other than JSON-RPC messages corrupts the protocol and breaks every tool. These pitfalls are well-documented, have clear mitigations, and must be addressed in the order dictated by build dependencies.

## Key Findings

### Recommended Stack

The stack is locked in — all versions confirmed against npm registry and cross-referenced against the Gmail server. Node.js 22 LTS with TypeScript 5.9 and native ESM is the only configuration that avoids polyfill complexity and matches the existing server contract. The MCP SDK, googleapis client, and google-auth-library are the only viable choices in their categories; there are no meaningful alternatives.

**Core technologies:**
- `@modelcontextprotocol/sdk` ^1.27.1: MCP protocol implementation — only production-supported STDIO path; no alternatives
- `googleapis` ^171.4.0: Google Calendar API v3 client — official, typed, handles auth token refresh automatically
- `google-auth-library` ^10.6.2: OAuth2 token lifecycle — explicit import required for mutex pattern and full TypeScript types
- `zod` ^4.3.6: Tool input schema validation — required peer dependency of MCP SDK 1.x; must be direct dependency
- `async-mutex` ^0.5.0: Token refresh serialization — required when multiple tools can fire concurrently
- `tsup` ^8.5.1: Bundler — produces single ESM file with shebang for `npx` execution
- `vitest` ^4.1.0: Test runner — native ESM, no configuration gymnastics unlike Jest with Node 22

### Expected Features

The 8-tool MVP covers all table-stakes operations with no gaps. Features are well-scoped and have clear implementation paths.

**Must have (table stakes):**
- `calendar_list_calendars` — prerequisite for multi-calendar workflows; required by all event tools that accept calendarId
- `calendar_list_events` with date range filter — core read operation; `singleEvents: true` + `orderBy: "startTime"` required
- `calendar_get_event` by ID — full details with attendees, conference data, recurrence
- `calendar_search_events` free text — universal agent ask; uses `q` param on `events.list`
- `calendar_get_freebusy` — multi-calendar availability; scheduling without this is half-baked
- `calendar_create_event` — write access is the primary MCP value; all-day vs timed event support required
- `calendar_update_event` partial update — must use `events.patch`, never `events.update`
- `calendar_delete_event` — completes CRUD; `sendUpdates: "all"` required for cancellation emails
- Fail-fast credential validation at startup — validates via `calendarList.list` probe before connecting transport
- Env-var-only OAuth2 (CLIENT_ID + CLIENT_SECRET + REFRESH_TOKEN) — no filesystem JSON

**Should have (competitive):**
- Greater-than-90% test coverage with mocked googleapis — rare in ecosystem; unit tests enforce all API parameter contracts
- Consistent `calendar_*` tool naming prefix — prevents collisions when multiple MCP servers load simultaneously
- Truncated descriptions in list responses / full details in get-event — LLM context window efficiency
- npx one-liner startup — zero-install experience; `npx -y @franciscpd/calendar-mcp-server`

**Defer (v2+):**
- Recurring event instance editing — complex Google API edge cases; document as known limitation
- `respond-to-event` (RSVP) — useful, low complexity, but not blocking v1
- Move event between calendars — low frequency, ownership transfer surprises
- ACL / calendar sharing management — high risk, out of scope

### Architecture Approach

The architecture is a dependency-ordered, layered module graph with no circular dependencies. Pure utility functions are built first, then auth, then individual tool files (each independent of the others), then server wiring, then the entry point. This ordering maps directly to an implementation phase sequence where each layer has testable contracts before the next layer depends on it.

**Major components:**
1. `auth/env.ts` — Validates env vars; exports typed `CalendarCredentials`; throws `EnvValidationError` on missing vars
2. `auth/client.ts` — Creates `OAuth2Client`; wraps `refreshAccessToken` with mutex; validates credentials via API probe; exports `{ calendar, auth }`
3. `utils/errors.ts` — `safeToolHandler` wrapper that catches all errors and returns `{ isError: true }` MCP results; prevents server crashes
4. `utils/date.ts` — ISO 8601 parsing; all-day vs timed detection; `EventDateTime` builder; encodes exclusive-end-date rule for all-day events
5. `utils/format.ts` — Shapes raw `calendar_v3.Schema$Event` into compact AI-readable JSON; truncates descriptions for list operations
6. `tools/*.ts` — One file per tool; each owns schema definition, parameter validation, Google API call, response formatting
7. `server.ts` — Instantiates `McpServer`; calls `registerTools(server, calendar)`
8. `index.ts` — Entry point: orchestrates startup sequence: env → client → validate → server → STDIO connect

### Critical Pitfalls

1. **stdout pollution breaks the entire server** — Any `console.log` on stdout corrupts the JSON-RPC stream; use `console.error` (stderr) exclusively; enforce with no-`console.log` rule from day one
2. **All-day event end date is exclusive** — `end.date` must be `start.date + 1`; a single-day event on March 20 requires `end.date = "2026-03-21"`; encode this in `utils/date.ts` with a dedicated test
3. **`sendUpdates: "all"` not optional** — Attendees receive no invitation emails without it; the default is `"none"`; hardcode to `"all"` in create, update, and delete tool implementations
4. **`singleEvents: true` must pair with `orderBy: "startTime"`** — Without `singleEvents: true`, recurring events return as RRULE masters not instances; without `orderBy`, the API returns a 400 error; always set both
5. **`events.patch` not `events.update`** — PUT semantics overwrite the entire event resource; PATCH semantics merge; one wrong method name silently clears all attendees and description on a partial update
6. **OAuth consent screen must be "Production"** — Refresh tokens expire in exactly 7 days when the Google Cloud project is in "Testing" mode; document in README prominently

## Implications for Roadmap

Based on research, build order must follow the dependency graph. Pitfalls map directly to phases — each phase has specific pitfalls that must be addressed before the next phase can depend on it correctly.

### Phase 1: Project Setup and Auth Foundation

**Rationale:** Auth is the dependency for everything. No tool works without a valid `OAuth2Client`. The mutex pattern and credential validation must be correct before any tool code is written. Stdout discipline must be enforced from the first line of code written, not retrofitted.
**Delivers:** Working `index.ts` startup sequence (env → client → validate → transport connect); `auth/env.ts`; `auth/client.ts` with mutex; `utils/logger.ts`; package.json with full dependency list; tsconfig; tsup config
**Addresses:** OAuth2 via env vars, credential validation at startup (table stakes)
**Avoids:** stdout pollution (Pitfall 1), 7-day token expiry from testing mode (Pitfall 6), mutex race condition (architecture pattern)

### Phase 2: Shared Utilities

**Rationale:** `utils/date.ts` and `utils/format.ts` are shared by multiple tools. Building them first with full test coverage guarantees all downstream tools get correct date handling and consistent formatting. `utils/errors.ts` (safeToolHandler) is required by every tool registration.
**Delivers:** `utils/errors.ts` with `safeToolHandler`; `utils/date.ts` with all-day detection and exclusive-end-date helper; `utils/format.ts` for event and calendar formatting; unit tests for all three
**Addresses:** All-day event support, timezone awareness, consistent response format (table stakes); context-efficient truncated descriptions (differentiator)
**Avoids:** All-day end date exclusive (Pitfall 2), mixing date/dateTime types (Pitfall 3), IANA timezone requirement (Pitfall 4)

### Phase 3: Read Tools

**Rationale:** Read tools are lower risk (no write side-effects), establish the tool registration pattern, and provide the event IDs needed to manually verify write tools. Build and test all read tools as a group before introducing write operations.
**Delivers:** `calendar_list_calendars`, `calendar_list_events`, `calendar_get_event`, `calendar_search_events`, `calendar_get_freebusy`; `tools/register.ts`; unit tests for each tool
**Addresses:** All read table stakes; calendarId defaulting to "primary"; singleEvents behavior
**Avoids:** singleEvents default returning RRULE masters (Pitfall 7); N+1 event fetching (architecture anti-pattern); MCP error format (must return `isError: true`, not thrown exceptions)

### Phase 4: Write Tools

**Rationale:** Write tools depend on correct date utilities (Phase 2) and established safeToolHandler pattern (Phase 2). All three Google-specific parameter pitfalls for writes (`sendUpdates`, `events.patch` vs `events.update`, `singleEvents` for search before update) must be addressed in this phase.
**Delivers:** `calendar_create_event`, `calendar_update_event`, `calendar_delete_event`; unit tests that explicitly assert `sendUpdates: "all"` and `events.patch()` are in API calls
**Addresses:** Create/update/delete table stakes; attendee management; partial update behavior
**Avoids:** Missing `sendUpdates` (Pitfall 5), PUT overwriting event fields (Pitfall 8)

### Phase 5: Package and Publish

**Rationale:** The npx one-liner and npm publish are delivery mechanisms, not features. They come last because they depend on all tools being complete and tested. The tsup build configuration, package.json `bin` field, and README setup instructions (including OAuth consent screen warning) are finalized here.
**Delivers:** Published npm package; working `npx -y @franciscpd/calendar-mcp-server`; README with setup instructions; complete test coverage report
**Addresses:** npx one-liner (differentiator); test coverage report
**Avoids:** OAuth consent screen documentation gap (Pitfall 6)

### Phase Ordering Rationale

- Auth before tools because every tool call requires a valid `OAuth2Client`; the mutex must be in place before concurrent tool calls are possible
- Utils before tools because `safeToolHandler`, `date.ts`, and `format.ts` are imported by all tools; testing them independently first guarantees the shared contracts are correct
- Read tools before write tools because reads are reversible, establish the registration pattern, and enable manual integration testing of write results
- Package last because it depends on feature completeness and accurate README (which requires knowing all setup pitfalls)

### Research Flags

Phases with standard patterns (skip research-phase):
- **Phase 1: Auth** — Pattern is fully documented in Gmail server source; direct copy with Calendar-specific variable names
- **Phase 5: Package** — Standard npm publish flow; tsup config already defined in STACK.md

Phases likely needing careful attention during implementation (not research, but implementation review):
- **Phase 2: Date utilities** — Three separate pitfalls land here; test coverage must be comprehensive before Phase 3/4 build on top
- **Phase 4: Write tools** — Two high-recovery-cost pitfalls (sendUpdates, PUT vs PATCH); unit tests must assert API call parameters explicitly, not just return values

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions confirmed against npm registry; Gmail server provides live reference implementation |
| Features | HIGH | 8-tool set cross-verified across 10+ ecosystem implementations and official Google Calendar API docs |
| Architecture | HIGH | Direct source inspection of Gmail MCP server; official Google Calendar API v3 reference |
| Pitfalls | HIGH | Most pitfalls verified against official Google documentation; several confirmed via real GitHub issues |

**Overall confidence:** HIGH

### Gaps to Address

- **Pagination handling:** The research recommends defaulting `maxResults: 10` and skipping pagination for v1. If Schico use cases require listing larger event sets, pagination (`nextPageToken`) will need to be added. Flag for validation during Phase 3 implementation.
- **`calendar_get_current_time` utility:** Research identifies this as a useful v1.x addition (present in nspady's server). Complexity is low. Add to Phase 3 if the implementation timeline permits; otherwise defer.
- **`events.patch` quota cost:** PATCH costs 3 quota units vs PUT's 1. At Schico scale (multi-tenant), this may matter at high request volumes. Acceptable for v1; monitor in production.

## Sources

### Primary (HIGH confidence)
- npm registry (all packages) — version confirmation for full dependency set
- `/home/franciscpd/Projects/mcp-server-gmail/src/` — reference implementation; auth pattern, mutex wrap, safeToolHandler, tool structure
- [Google Calendar API v3 Reference](https://developers.google.com/workspace/calendar/api/v3/reference) — resource types, method parameters, error codes
- [Google Calendar API events.patch](https://developers.google.com/workspace/calendar/api/v3/reference/events/patch) — PATCH vs PUT semantics
- [Google Calendar API Inviting Attendees](https://developers.google.com/workspace/calendar/api/concepts/inviting-attendees-to-events) — sendUpdates requirement
- [MCP Transports Specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) — STDIO stdout constraint
- [Google OAuth2 Testing Mode 7-day Expiry](https://support.google.com/cloud/answer/15549945) — refresh token lifetime in testing mode

### Secondary (MEDIUM confidence)
- [nspady/google-calendar-mcp](https://github.com/nspady/google-calendar-mcp) — feature comparison; 364 stars, 12 tools; uses filesystem JSON credentials
- [PulseMCP Google Calendar servers directory](https://www.pulsemcp.com/servers?q=google-calendar) — 21 implementations; ecosystem feature baseline
- [sendUpdates missing — Flowise Issue #5222](https://github.com/FlowiseAI/Flowise/issues/5222) — real-world confirmation of Pitfall 5
- [Refresh Token Expiry — freeCodeCamp Issue #1885](https://github.com/freeCodeCamp/chapter/issues/1885) — real-world confirmation of Pitfall 6

### Tertiary (LOW confidence)
- None — all significant findings have primary or secondary source support

---
*Research completed: 2026-03-19*
*Ready for roadmap: yes*
