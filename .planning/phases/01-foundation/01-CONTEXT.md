# Phase 1: Foundation - Context

**Gathered:** 2026-03-19
**Status:** Ready for planning

<domain>
## Phase Boundary

Auth, infrastructure, and shared utilities that every tool depends on. The server starts, validates credentials, and crashes fast with a clear error on bad config — all without ever touching stdout. Includes: env validation, OAuth2 client with mutex, STDIO transport wiring, logger, safeToolHandler, date utilities, format utilities.

</domain>

<decisions>
## Implementation Decisions

### Error Messages — Startup
- Missing env vars: list ALL missing variables in a single error message, one per line, then exit with code 1
- Invalid credentials (OAuth2 probe fails): generic friendly message + hint to check credentials and Calendar API enablement — no HTTP status codes exposed
- No credential values ever appear in error messages or logs (AUTH-04)

### Error Messages — Tool Responses
- Tool errors return direct, clear messages without action suggestions
- Error messages MUST include the calendarId/eventId that caused the error for context (e.g., "Event not found: eventId='abc123' in calendar 'primary'")
- Errors are returned as `{ isError: true, content: [{ type: 'text', text: message }] }` via safeToolHandler — server never crashes

### Startup Output
- On successful startup, print to stderr: server name + authenticated email (2 lines)
- Format: "Calendar MCP Server started" + "Authenticated as: user@gmail.com"
- On shutdown (SIGINT/SIGTERM), print to stderr: "Calendar MCP Server shutting down"

### Logger
- Format: `[calendar-mcp] 2026-03-19T18:30:00Z LEVEL message` — with ISO timestamps, aligned with Gmail server
- Levels: error, warn, info, debug
- Default LOG_LEVEL: `info` (shows startup, shutdown, and errors)
- Configurable via LOG_LEVEL env var
- All output to stderr, never stdout

### Date Utilities
- Accepted input formats: ISO 8601 strict only
  - All-day: `"2026-03-20"` (date string, no time component)
  - Timed: `"2026-03-20T14:00:00-03:00"` or `"2026-03-20T14:00:00Z"` (with timezone offset)
  - Rejected: natural language ("tomorrow"), locale formats ("20/03/2026"), datetime without timezone
- All-day events use Google's native all-day format (`{ date: "2026-03-20" }` field, not dateTime with 00:01-23:59)
- All-day end date: automatically calculated as start + 1 day (Google exclusive-end encoding) when end is not provided
- Invalid date input: return clear MCP error with the invalid value + expected format example
- Detection: string contains 'T' = timed event; no 'T' = all-day event

### Claude's Discretion
- Exact safeToolHandler implementation details
- HTTP status to friendly message mapping specifics
- Logger internal implementation
- Zod schema validation details for tool parameters

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Architecture
- `.planning/research/ARCHITECTURE.md` — Full system architecture, component responsibilities, data flows, patterns (safeToolHandler, mutex, fail-fast validation)
- `.planning/research/STACK.md` — Technology stack with exact versions, installation commands, alternatives considered

### Requirements
- `.planning/REQUIREMENTS.md` — AUTH-01 through AUTH-05, INFR-01 through INFR-04 (all Phase 1 requirements)
- `.planning/PRD.md` — Tool specifications, project structure, authentication flow, error handling patterns

### Reference Implementation
- `~/Projects/mcp-server-gmail/src/auth/env.ts` — Env validation pattern to mirror
- `~/Projects/mcp-server-gmail/src/auth/client.ts` — OAuth2 client + mutex pattern to mirror
- `~/Projects/mcp-server-gmail/src/server.ts` — Server initialization pattern
- `~/Projects/mcp-server-gmail/src/index.ts` — Entry point startup flow
- `~/Projects/mcp-server-gmail/src/tools/register.ts` — Tool registration aggregation pattern

### Pitfalls
- `.planning/research/PITFALLS.md` — Known pitfalls and anti-patterns to avoid

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- No existing code — greenfield project

### Established Patterns
- Gmail MCP server (`~/Projects/mcp-server-gmail/`) is the reference architecture — same auth pattern, module structure, build tooling
- Pattern: one file per tool, register.ts as aggregation point
- Pattern: safeToolHandler wraps every tool handler
- Pattern: mutex on OAuth2Client.refreshAccessToken

### Integration Points
- Entry point: `src/index.ts` — orchestrates env → client → validate → server → STDIO
- Transport: `StdioServerTransport` from `@modelcontextprotocol/sdk`
- Google API: `googleapis` calendar_v3.Calendar client passed to all tools

</code_context>

<specifics>
## Specific Ideas

- Architecture must mirror Gmail server for consistency across MCP servers
- Designed for Schico's `McpClientService` which injects env vars per user (multi-tenant)
- Same Google Cloud project as Gmail server — just enable Calendar API and add calendar scopes

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 01-foundation*
*Context gathered: 2026-03-19*
