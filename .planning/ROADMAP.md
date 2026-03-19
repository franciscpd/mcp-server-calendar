# Roadmap: Calendar MCP Server

## Overview

Start with a working auth foundation and infrastructure (STDIO transport, error safety, date utilities), then layer in read tools, write tools, and finally publish the package. Each phase delivers a coherent, independently verifiable capability. Auth and shared utilities ship together in Phase 1 because no tool works without them. Read tools come before write tools because they have no side effects and establish the registration pattern. Packaging comes last because it wraps everything that exists.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: Foundation** - Auth, infrastructure, and shared utilities that every tool depends on
- [ ] **Phase 2: Read Tools** - All five read operations: list, get, search, freebusy
- [ ] **Phase 3: Write Tools** - Create, update, and delete with correct attendee and patch semantics
- [ ] **Phase 4: Package and Publish** - npm publish, npx one-liner, tests, and README

## Phase Details

### Phase 1: Foundation
**Goal**: The server starts, validates credentials, and crashes fast with a clear error on bad config — all without ever touching stdout
**Depends on**: Nothing (first phase)
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, INFR-01, INFR-02, INFR-03, INFR-04
**Success Criteria** (what must be TRUE):
  1. Running `npx . -- --missing-env` exits with code 1 and a descriptive message naming the missing variable, with no credential values in the output
  2. Running with valid credentials prints a startup confirmation to stderr and no output to stdout
  3. Tool errors return an MCP error response without crashing the server process
  4. All-day events constructed via date utilities have an end date exactly one day after start (exclusive-end encoding)
  5. Concurrent tool calls do not trigger parallel token refresh races (mutex enforced)
**Plans**: TBD

Plans:
- [ ] 01-01: Project scaffold, package.json, tsconfig, tsup config, env validation, OAuth2 client with mutex
- [ ] 01-02: STDIO transport wiring, logger, safeToolHandler, date utilities, format utilities

### Phase 2: Read Tools
**Goal**: Users (AI agents) can retrieve any calendar data they need — calendars, event lists, full event details, free-text search results, and free/busy windows
**Depends on**: Phase 1
**Requirements**: READ-01, READ-02, READ-03, READ-04, READ-05, READ-06, READ-07
**Success Criteria** (what must be TRUE):
  1. `calendar_list_calendars` returns id, summary, primary flag, timezone, and color for every calendar on the account
  2. `calendar_list_events` returns events within a specified date range with timezone-aware start/end times; recurring events appear as individual instances
  3. `calendar_get_event` returns full event details including description, attendees with RSVP status, recurrence rules, and reminders
  4. `calendar_search_events` returns events matching a free-text query across summaries, descriptions, locations, and attendee names
  5. `calendar_get_freebusy` returns busy time blocks for one or more calendars within a requested time range
**Plans**: TBD

Plans:
- [ ] 02-01: list-calendars, list-events, get-event tools with unit tests
- [ ] 02-02: search-events, get-freebusy tools with unit tests

### Phase 3: Write Tools
**Goal**: Users (AI agents) can create, modify, and delete calendar events with correct attendee notifications and partial-update semantics
**Depends on**: Phase 2
**Requirements**: WRIT-01, WRIT-02, WRIT-03, WRIT-04, WRIT-05
**Success Criteria** (what must be TRUE):
  1. `calendar_create_event` creates a timed event with summary, start, end, description, location, and attendees; Google sends invitation emails automatically
  2. `calendar_create_event` creates an all-day event using a date string (no time component) with correct exclusive end-date encoding
  3. `calendar_update_event` with partial fields changes only those fields; unspecified fields remain unchanged (events.patch semantics confirmed by test)
  4. `calendar_delete_event` removes the event and Google sends cancellation emails to attendees
**Plans**: TBD

Plans:
- [ ] 03-01: create-event, update-event, delete-event tools with unit tests asserting sendUpdates and patch semantics

### Phase 4: Package and Publish
**Goal**: Anyone can run the server via `npx -y @franciscpd/calendar-mcp-server` with three env vars and have a working MCP calendar integration
**Depends on**: Phase 3
**Requirements**: PACK-01, PACK-02, PACK-03, PACK-04
**Success Criteria** (what must be TRUE):
  1. `npx -y @franciscpd/calendar-mcp-server` starts the server without a global install
  2. Test suite passes with greater-than-90% coverage (mocked Google API, all tool schemas validated)
  3. README contains OAuth2 setup steps, the OAuth consent screen production-mode warning, and config examples for Claude Desktop and Cursor
  4. Package is published to npm as `@franciscpd/calendar-mcp-server` with correct bin entry and MIT license
**Plans**: TBD

Plans:
- [ ] 04-01: Final test pass, coverage report, tsup build, npm publish, README

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation | 0/2 | Not started | - |
| 2. Read Tools | 0/2 | Not started | - |
| 3. Write Tools | 0/1 | Not started | - |
| 4. Package and Publish | 0/1 | Not started | - |
