# Architecture Research

**Domain:** Google Calendar MCP Server (TypeScript/Node.js)
**Researched:** 2026-03-19
**Confidence:** HIGH — based on direct inspection of the Gmail MCP server source code (the reference architecture) and official Google Calendar API v3 documentation.

## Standard Architecture

### System Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                         MCP Client                               │
│          (Claude Desktop / Cursor / Schico McpClientService)     │
└─────────────────────────────┬────────────────────────────────────┘
                              │ STDIO (JSON-RPC 2.0)
┌─────────────────────────────▼────────────────────────────────────┐
│                       index.ts (Entry Point)                     │
│  1. validateEnv()  →  2. createCalendarClient()  →               │
│  3. validateCredentials()  →  4. createServer()  →               │
│  5. server.connect(StdioServerTransport)                         │
└──────┬───────────────────────────────────────────────────────────┘
       │
       ├──── auth/ ──────────────────────────────────────────────┐
       │     env.ts          Validate env vars, typed credentials │
       │     client.ts       OAuth2 client creation, mutex wrap,  │
       │                     credential validation via API call    │
       └─────────────────────────────────────────────────────────┘
       │
       ├──── server.ts ──────────────────────────────────────────┐
       │     McpServer instantiation                              │
       │     registerTools(server, calendar)                      │
       └─────────────────────────────────────────────────────────┘
       │
       ├──── tools/ ─────────────────────────────────────────────┐
       │     register.ts          Aggregates all tool registrations│
       │     list-calendars.ts    calendarList.list               │
       │     list-events.ts       events.list                     │
       │     get-event.ts         events.get                      │
       │     search-events.ts     events.list (q param)           │
       │     get-freebusy.ts      freebusy.query                  │
       │     create-event.ts      events.insert                   │
       │     update-event.ts      events.patch (partial update)   │
       │     delete-event.ts      events.delete                   │
       └─────────────────────────────────────────────────────────┘
       │
       └──── utils/ ─────────────────────────────────────────────┐
             errors.ts       safeToolHandler, toolError, categories│
             logger.ts       stderr logger (LOG_LEVEL env var)     │
             date.ts         date parsing, all-day vs timed detect │
             format.ts       event formatting for readable output  │
             └──────────────────────────────────────────────────┘
                              │
                              │ googleapis calendar_v3
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Google Calendar API v3                        │
│  calendarList.list  events.list  events.get  events.insert      │
│  events.patch  events.delete  freebusy.query                    │
└─────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Communicates With |
|-----------|----------------|-------------------|
| `index.ts` | Entry point: orchestrates startup, wires components, connects transport | auth/, server.ts, MCP SDK transport |
| `auth/env.ts` | Read and validate env vars; export typed `CalendarCredentials` | index.ts |
| `auth/client.ts` | Create `OAuth2Client`, set refresh token, wrap `refreshAccessToken` with mutex, validate creds via API | index.ts, googleapis |
| `server.ts` | Instantiate `McpServer`, invoke `registerTools` | tools/register.ts, MCP SDK |
| `tools/register.ts` | Import all tool modules; register each with server | All tool files, server.ts |
| `tools/*.ts` | Each file owns one tool: schema definition, param validation, Google API call, response formatting | utils/errors.ts, utils/format.ts, googleapis |
| `utils/errors.ts` | `safeToolHandler` wrapper; `toolError` builder; HTTP status → friendly message mapping | All tool files |
| `utils/logger.ts` | Structured stderr logging at levels: error/warn/info/debug; LOG_LEVEL env var | index.ts, auth/client.ts |
| `utils/date.ts` | Parse ISO 8601 strings; detect all-day vs timed events; build `EventDateTime` objects | tools/create-event.ts, tools/update-event.ts |
| `utils/format.ts` | Shape raw `calendar_v3.Schema$Event` into compact JSON for AI consumption | tools/list-events.ts, tools/get-event.ts, tools/search-events.ts |

## Recommended Project Structure

```
src/
├── auth/
│   ├── env.ts              # validateEnv() → CalendarCredentials; EnvValidationError
│   ├── env.test.ts         # Unit tests for env validation
│   └── client.ts           # createCalendarClient(); validateCredentials(); CredentialValidationError
├── tools/
│   ├── register.ts         # registerTools(server, calendar) — aggregation point
│   ├── list-calendars.ts   # calendar_list_calendars
│   ├── list-calendars.test.ts
│   ├── list-events.ts      # calendar_list_events
│   ├── list-events.test.ts
│   ├── get-event.ts        # calendar_get_event
│   ├── get-event.test.ts
│   ├── search-events.ts    # calendar_search_events
│   ├── search-events.test.ts
│   ├── get-freebusy.ts     # calendar_get_freebusy
│   ├── get-freebusy.test.ts
│   ├── create-event.ts     # calendar_create_event
│   ├── create-event.test.ts
│   ├── update-event.ts     # calendar_update_event (events.patch)
│   ├── update-event.test.ts
│   ├── delete-event.ts     # calendar_delete_event
│   └── delete-event.test.ts
├── utils/
│   ├── errors.ts           # safeToolHandler, toolError, categorizeError
│   ├── errors.test.ts
│   ├── logger.ts           # stderr logger, LOG_LEVEL env var
│   ├── date.ts             # ISO 8601 parsing, all-day detection, EventDateTime builder
│   ├── date.test.ts
│   ├── format.ts           # formatEvent(), formatCalendar(), formatFreeBusy()
│   └── format.test.ts
├── server.ts               # createServer(client) → McpServer
└── index.ts                # main(): env → client → validate → server → stdio
```

### Structure Rationale

- **`auth/`:** Separated from tools because auth concerns (env vars, OAuth2 lifecycle, token refresh serialization) need to be tested independently and reused by index.ts without importing any tool.
- **`tools/`:** One file per tool mirrors the Gmail server pattern and makes each tool independently testable. `register.ts` is the sole aggregation point — add a tool file, add one line to register.ts.
- **`utils/`:** Shared helpers with no circular dependencies. `errors.ts` must not import from `tools/`. `date.ts` and `format.ts` are Calendar-specific utilities that don't exist in the Gmail server and need to be created fresh.

## Architectural Patterns

### Pattern 1: safeToolHandler Wrapper

**What:** Every tool handler is wrapped in `safeToolHandler(async () => { ... })`. The wrapper catches all thrown errors, categorizes them by HTTP status code, and returns a `{ isError: true, content: [...] }` MCP result rather than crashing the server.

**When to use:** Every single tool registration — no exceptions.

**Trade-offs:** Server stays alive through API errors (good for production); a bug inside a handler silently becomes an error response (surface with test coverage).

**Example:**
```typescript
server.tool('calendar_list_events', 'description', schema, (params) =>
  safeToolHandler(async () => {
    const response = await calendar.events.list({ ... });
    return { content: [{ type: 'text', text: JSON.stringify(formatEvents(response.data.items), null, 2) }] };
  })
);
```

### Pattern 2: Mutex-Wrapped Token Refresh

**What:** `auth.refreshAccessToken` is wrapped with `async-mutex` so concurrent tool calls that all trigger a token expiry do not race to refresh the same token simultaneously.

**When to use:** Applied once in `auth/client.ts`; all tools inherit it via the shared `auth` instance.

**Trade-offs:** Adds the `async-mutex` dependency (already in the Gmail server `package.json`); prevents redundant refresh requests and potential credential invalidation from concurrent refreshes.

**Example:**
```typescript
const refreshMutex = new Mutex();
const originalRefresh = auth.refreshAccessToken.bind(auth);
auth.refreshAccessToken = () => refreshMutex.runExclusive(() => originalRefresh());
```

### Pattern 3: Fail-Fast Credential Validation

**What:** On startup, after creating the OAuth2 client, call `calendar.calendarList.list({ maxResults: 1 })` as a validation probe. If it throws, surface a `CredentialValidationError` and `process.exit(1)` before connecting the MCP transport.

**When to use:** Startup only. Tools themselves use `safeToolHandler` — not process exit.

**Trade-offs:** Adds ~200ms startup latency; prevents confusing "tool returns error" behavior when the real problem is bad credentials. Worth it.

### Pattern 4: Partial Update via events.patch

**What:** `calendar_update_event` uses `events.patch` (not `events.update`). Only the fields present in the request body are modified; absent fields are left unchanged.

**When to use:** All calendar event update operations. Never use `events.update` for partial changes — it replaces the entire event resource.

**Trade-offs:** Requires careful schema design (all fields optional except `eventId`). Simpler for the AI caller than requiring a full read-modify-write cycle.

## Data Flow

### Startup Flow

```
process.env
    ↓ validateEnv()
CalendarCredentials { clientId, clientSecret, refreshToken }
    ↓ createCalendarClient()
{ calendar: calendar_v3.Calendar, auth: OAuth2Client }
    ↓ validateCredentials(calendar)  [probe: calendarList.list maxResults:1]
authenticated email logged to stderr
    ↓ createServer(client)
McpServer with 8 tools registered
    ↓ server.connect(StdioServerTransport)
[listening for JSON-RPC on stdin]
```

### Per-Tool Request Flow

```
MCP Client
    → JSON-RPC tool call on stdin
    → McpServer routes to tool handler
    → safeToolHandler wrapper invoked
        → params validated by Zod schema
        → googleapis calendar method called (auto-refreshes token if expired)
        → raw API response transformed by format.ts helpers
        → JSON string returned as MCP text content
    → JSON-RPC response on stdout
MCP Client receives result
```

### Error Flow

```
googleapis throws GaxiosError
    → safeToolHandler catches
    → categorizeError() maps HTTP status:
        401/403 → "Authentication failed. Check your OAuth credentials."
        429     → "Calendar API rate limit exceeded. Try again in a few seconds."
        404     → "Event/calendar not found."
        ENOTFOUND/ECONNREFUSED → "Failed to connect to Calendar API."
        other   → error.message passthrough
    → toolError(message) → { isError: true, content: [{ type: 'text', text: message }] }
    → returned to MCP client (server does NOT crash)
```

### Date/Time Handling Flow

```
Tool param: start = "2026-03-20" or "2026-03-20T14:00:00-03:00"
    → date.ts: isAllDay(value) → boolean (no 'T' in string = all-day)
    → buildEventDateTime(value):
        all-day  → { date: "2026-03-20" }
        timed    → { dateTime: "2026-03-20T14:00:00-03:00" }
    → Google API accepts EventDateTime object
```

## Scaling Considerations

This is a single-user-per-process STDIO server. Scaling is not a server-side concern — it is handled by the host application (Schico) that spawns one process per user with per-user env vars.

| Scale | Architecture Adjustment |
|-------|--------------------------|
| Single user | One `npx` process, STDIO transport — the intended model |
| Multi-user (Schico) | Host spawns N processes, injects credentials via env vars per spawn — no server changes needed |
| High-frequency agent loops | Google Calendar API rate limits: 1,000,000 queries/day, 500 requests/100s per user — add exponential backoff in `safeToolHandler` if needed in a future version |

## Anti-Patterns

### Anti-Pattern 1: Calling events.update Instead of events.patch for Partial Updates

**What people do:** Use `events.update` (HTTP PUT) when only changing one field (e.g., updating the summary of an event).

**Why it's wrong:** `events.update` replaces the entire event resource. Omitting any field (attendees, recurrence, reminders) silently deletes it.

**Do this instead:** Always use `events.patch` (HTTP PATCH) for `calendar_update_event`. Patch merges the provided fields and leaves the rest untouched.

### Anti-Pattern 2: Putting the Mutex Inside the Tool

**What people do:** Add per-tool mutex or retry logic when token refresh conflicts appear during testing.

**Why it's wrong:** Duplicates synchronization logic across all 8 tools; misses the root cause (concurrent refresh).

**Do this instead:** Apply the mutex once in `auth/client.ts` on the `OAuth2Client` instance, before it is passed anywhere. All tools inherit correct behavior automatically.

### Anti-Pattern 3: Logging to stdout

**What people do:** Use `console.log()` for debug output during development.

**Why it's wrong:** STDIO transport uses stdout for JSON-RPC. Any non-JSON-RPC bytes on stdout corrupt the protocol and break the MCP client connection.

**Do this instead:** Always log to `process.stderr.write(...)` — the `logger.ts` utility does this correctly. Never use `console.log`.

### Anti-Pattern 4: Using process.exit() Inside Tool Handlers

**What people do:** Call `process.exit(1)` when a tool encounters an API error.

**Why it's wrong:** The MCP server process dies, terminating the entire session for an error that may be transient (rate limit, network blip).

**Do this instead:** Use `safeToolHandler` to return `{ isError: true }` results for tool-level errors. Reserve `process.exit(1)` exclusively for startup failures (credential validation, missing env vars).

### Anti-Pattern 5: Fetching Full Event Details for List Operations

**What people do:** Call `events.get` for each event ID returned by `events.list` to get full details.

**Why it's wrong:** N+1 API calls for a list operation; quickly hits rate limits; slow for an AI agent waiting for a response.

**Do this instead:** `events.list` already returns the full event resource in its `items[]` array. Use those fields directly. Only call `events.get` in the `calendar_get_event` tool when a specific event ID is requested.

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| Google Calendar API v3 | `googleapis` npm package (`calendar_v3.Calendar`) — auto token refresh via `google-auth-library` | All 8 tools use this. Same `googleapis` version already in Gmail server. |
| Google OAuth2 | `google-auth-library` `OAuth2Client` with refresh token grant | No user-facing auth flow — server receives already-obtained refresh token via env vars |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| `index.ts` ↔ `auth/` | Direct import; `CalendarCredentials` type flows from env.ts through index.ts to client.ts | No circular deps |
| `server.ts` ↔ `tools/register.ts` | Direct function call: `registerTools(server, calendar)` | `server.ts` does not know individual tool names |
| `tools/*.ts` ↔ `utils/` | Direct imports; utils have no imports from tools/ | One-directional dependency — utils are pure helpers |
| `tools/*.ts` ↔ googleapis | Injected `calendar_v3.Calendar` instance; tools never construct their own auth | Calendar API client is created once at startup and passed down |

## Build Order Implications

Build order follows dependency graph (no circular deps exist):

1. **`utils/`** — Pure helpers with no internal deps. Build and test first.
   - `utils/logger.ts` (no deps)
   - `utils/errors.ts` (no deps)
   - `utils/date.ts` (no deps)
   - `utils/format.ts` (no deps)

2. **`auth/`** — Depends on `utils/logger.ts` and `googleapis`.
   - `auth/env.ts`
   - `auth/client.ts`

3. **`tools/`** — Depends on `utils/` and `googleapis`. Each tool is independent of the others.
   - `tools/register.ts` (depends on all tool files)

4. **`server.ts`** — Depends on `tools/register.ts` and MCP SDK.

5. **`index.ts`** — Depends on all of the above. Build last.

## Sources

- Direct source inspection: `/home/franciscpd/Projects/mcp-server-gmail/src/` (the reference implementation)
- [Google Calendar API v3 Reference](https://developers.google.com/workspace/calendar/api/v3/reference) — official resource and method listing
- [Google Calendar API Error Handling](https://developers.google.com/workspace/calendar/api/guides/errors) — HTTP status codes and recommended patterns
- [events.list Parameters](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) — pagination (pageToken/nextPageToken), date filtering
- [Freebusy: query](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query) — availability endpoint
- [googleapis npm package](https://www.npmjs.com/package/@googleapis/calendar) — TypeScript types for `calendar_v3`

---
*Architecture research for: Google Calendar MCP Server*
*Researched: 2026-03-19*
