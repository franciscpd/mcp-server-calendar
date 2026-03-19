# Requirements: Calendar MCP Server

**Defined:** 2026-03-19
**Core Value:** AI agents can manage a user's Google Calendar through a simple, reliable MCP interface

## v1 Requirements

### Authentication

- [ ] **AUTH-01**: Server validates presence of GOOGLE_CALENDAR_CLIENT_ID, GOOGLE_CALENDAR_CLIENT_SECRET, GOOGLE_CALENDAR_REFRESH_TOKEN at startup
- [ ] **AUTH-02**: Server creates OAuth2 client and performs test API call to validate credentials
- [ ] **AUTH-03**: Server exits with code 1 and descriptive error message on missing or invalid credentials
- [ ] **AUTH-04**: No credential values appear in any log line, error message, or tool response
- [ ] **AUTH-05**: Token refresh is protected by async-mutex to prevent concurrent refresh races

### Read Tools

- [ ] **READ-01**: User can list all calendars with id, summary, primary flag, timezone, and color
- [ ] **READ-02**: User can list events from a calendar within a date range (default: next 7 days, max results configurable)
- [ ] **READ-03**: User can get full event details by event ID including description, attendees with RSVP status, recurrence, reminders
- [ ] **READ-04**: User can search events by free-text query across summaries, descriptions, locations, and attendee names
- [ ] **READ-05**: User can check free/busy availability for one or more calendars within a time range
- [ ] **READ-06**: List and search operations expand recurring events into individual instances via singleEvents=true
- [ ] **READ-07**: All event responses include timezone-aware start/end times respecting calendar timezone settings

### Write Tools

- [ ] **WRIT-01**: User can create a calendar event with summary, start, end, optional description, location, and attendees
- [ ] **WRIT-02**: User can create both all-day events (date string) and timed events (ISO 8601 with timezone)
- [ ] **WRIT-03**: User can update an existing event with partial fields only (uses events.patch, omitted fields unchanged)
- [ ] **WRIT-04**: User can delete a calendar event by ID
- [ ] **WRIT-05**: When attendees are specified, Google sends invitation/cancellation emails automatically (sendUpdates: "all")

### Infrastructure

- [ ] **INFR-01**: Server communicates via STDIO transport with valid JSON-RPC framing (no stdout pollution)
- [ ] **INFR-02**: All logging goes to stderr, never stdout
- [ ] **INFR-03**: Tool errors return MCP error responses without crashing the server process
- [ ] **INFR-04**: Date utilities handle all-day exclusive end dates correctly (single day = end date + 1)

### Packaging

- [ ] **PACK-01**: Published to npm as @franciscpd/calendar-mcp-server with bin entry
- [ ] **PACK-02**: Works via `npx -y @franciscpd/calendar-mcp-server` without global install
- [ ] **PACK-03**: Unit tests pass with >90% coverage using vitest with mocked Google API
- [ ] **PACK-04**: README contains OAuth2 setup instructions and config examples for Claude Desktop and Cursor

## v2 Requirements

### Additional Tools

- **TOOL-01**: User can RSVP to event invitations (accept/decline/tentative)
- **TOOL-02**: User can list available calendar colors
- **TOOL-03**: User can get current time in any timezone

### Advanced Features

- **ADV-01**: User can edit individual instances of recurring events
- **ADV-02**: User can manage calendar sharing/ACL permissions

## Out of Scope

| Feature | Reason |
|---------|--------|
| Web/SSE transport | STDIO only, matching Gmail server pattern |
| OAuth token generation flow | Users bring their own refresh token |
| Push notifications / webhooks | Polling via tools is sufficient for v1 |
| dotenv / filesystem credential files | Env-var-only for multi-tenant Schico compatibility |
| Multi-account management | One set of credentials per server instance |
| quickAdd (natural language event creation) | Google's NLP parsing is unpredictable; explicit params are more reliable for AI agents |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTH-01 | Phase 1 | Pending |
| AUTH-02 | Phase 1 | Pending |
| AUTH-03 | Phase 1 | Pending |
| AUTH-04 | Phase 1 | Pending |
| AUTH-05 | Phase 1 | Pending |
| INFR-01 | Phase 1 | Pending |
| INFR-02 | Phase 1 | Pending |
| INFR-03 | Phase 1 | Pending |
| INFR-04 | Phase 1 | Pending |
| READ-01 | Phase 2 | Pending |
| READ-02 | Phase 2 | Pending |
| READ-03 | Phase 2 | Pending |
| READ-04 | Phase 2 | Pending |
| READ-05 | Phase 2 | Pending |
| READ-06 | Phase 2 | Pending |
| READ-07 | Phase 2 | Pending |
| WRIT-01 | Phase 3 | Pending |
| WRIT-02 | Phase 3 | Pending |
| WRIT-03 | Phase 3 | Pending |
| WRIT-04 | Phase 3 | Pending |
| WRIT-05 | Phase 3 | Pending |
| PACK-01 | Phase 4 | Pending |
| PACK-02 | Phase 4 | Pending |
| PACK-03 | Phase 4 | Pending |
| PACK-04 | Phase 4 | Pending |

**Coverage:**
- v1 requirements: 25 total
- Mapped to phases: 25
- Unmapped: 0

---
*Requirements defined: 2026-03-19*
*Last updated: 2026-03-19 after roadmap creation — all requirements mapped*
