# Feature Research

**Domain:** Google Calendar MCP Server (AI agent calendar integration)
**Researched:** 2026-03-19
**Confidence:** HIGH for table stakes (cross-verified across 10+ implementations); MEDIUM for differentiators (fewer sources, ecosystem still maturing)

## Feature Landscape

### Table Stakes (Users Expect These)

Features every Google Calendar MCP server provides. Missing any of these means the server is incomplete by ecosystem standards.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| list-calendars | Every user has multiple calendars; agents need to know which exist | LOW | Returns id, summary, primary flag, timezone, color |
| list-events (with date range filter) | Core calendar read operation — what's on my calendar? | LOW | timeMin/timeMax ISO 8601, maxResults cap; default window needed |
| get-event (by ID) | Agents resolve event IDs from list then fetch details | LOW | Full fields: attendees with RSVP, recurrence, reminders, conference data |
| search-events (free text) | "Find the meeting with John" — universal user ask | LOW | Searches summary, description, location, attendees |
| create-event | Write access is the primary value of an MCP server over read-only | MEDIUM | All-day vs timed events; attendee invitation emails are automatic via Google |
| update-event (partial) | Edit without overwriting entire event | MEDIUM | Patch semantics — omitted fields unchanged; Google patch vs update distinction matters |
| delete-event | Complete CRUD | LOW | Sends cancellation emails if attendees present |
| get-freebusy | Scheduling AI agents need availability before booking | LOW | Multi-calendar; returns busy slots; used for conflict detection |
| OAuth2 via env vars | Standard deployment pattern for personal/single-user servers | LOW | CLIENT_ID + CLIENT_SECRET + REFRESH_TOKEN; no filesystem JSON |
| Credential validation at startup | Users expect clear failure mode, not silent broken state | LOW | Fail-fast with descriptive error before MCP server starts accepting calls |
| All-day event support | Date-only strings ("2026-03-20") vs datetime strings ("2026-03-20T14:00:00Z") | LOW | Google Calendar API uses different field (`date` vs `dateTime`) |
| Timezone awareness | Calendar events always have timezone context | MEDIUM | Must respect event timezone, not server timezone; ISO 8601 with offset |
| Attendee management | Meetings require invitees; invitation emails sent automatically | LOW | String array of emails at create/update; Google handles email dispatch |
| Error handling (non-crashing) | Tool errors should not crash the server process | LOW | Return error in MCP tool result; rate limits return friendly message |

### Differentiators (Competitive Advantage)

Features present in some implementations but not all. These are where this server can distinguish itself.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Multi-tenant via env vars (no credential files) | Enables web app integration (e.g., Schico) where each user has their own token; competitors use filesystem JSON | LOW | Already planned; most competitors use GOOGLE_OAUTH_CREDENTIALS file path — this server's env-var-only pattern is explicitly for programmatic multi-tenant injection |
| npx one-liner startup | Zero-install experience for Claude Desktop / Cursor users; mirrors Gmail server | LOW | `npx -y @franciscpd/calendar-mcp-server`; eliminates clone+build friction |
| Consistent tool naming (`calendar_*` prefix) | Avoids tool name collisions when multiple MCP servers are loaded simultaneously | LOW | Namespace prevents conflict with other servers; some competitors use bare names like `list_events` |
| Fail-fast credential validation (test API call on startup) | Immediate feedback on bad tokens instead of first-use failure in the middle of a conversation | LOW | Performs `list-calendars` call at startup and exits with specific error on failure |
| >90% test coverage with mocked Google API | Confidence in correctness without real API calls in CI; rare in the ecosystem | MEDIUM | vitest + mock googleapis; most competitors have minimal or no tests |
| Mirrors established Gmail MCP server structure | Schico integration team already knows the pattern; reduced onboarding; predictable structure across tools | LOW | Same `src/auth.ts`, `src/tools/*.ts`, `src/utils/*.ts` layout |
| Truncated descriptions in list vs full in get-event | LLM context window efficiency — list returns summary, get returns full detail | LOW | Prevents token exhaustion when listing many events; pattern not universally followed |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Recurring event instance management (editing single occurrences) | Users want to edit "just this Tuesday" | Requires `eventId` + `?recurringEventId` parameter and special handling for THISANDFOLLOWING vs SINGLE scopes; complex edge cases; Google's behavior around organizer vs attendee editing is inconsistent | Defer to v2; create-event and update-event cover the primary case; document as known limitation |
| OAuth token generation flow (interactive auth) | "Just let me log in from the server" | Requires a web redirect flow incompatible with STDIO transport; adds a browser dependency; creates a stateful auth server inside the MCP server | Users bring their own refresh token via OAuth Playground or existing tooling; document this clearly in README |
| Push notifications / webhooks | "Alert me when events change" | Requires a public HTTP endpoint and long-running channel management; incompatible with STDIO, stateless MCP design | Agents poll via list-events or search-events as needed |
| Calendar sharing / ACL management | Power users want to share calendars | ACL operations are high-privilege, risky if called incorrectly; out of scope for a scheduling assistant | Read-only: list-calendars returns access role; management is a separate concern |
| quickAdd (natural language text parsing) | "Lunch with Sarah tomorrow at noon" as a string | Google's quickAdd parses but returns unpredictable results; LLMs can already parse natural language and call create-event with structured params — duplicates capability | LLM parses the text and calls `calendar_create_event` with explicit start/end; more reliable |
| Move-event (transfer to different calendar) | Organizational housekeeping | Low frequency use case; Google's move API changes organizer ownership which is often surprising; adds a tool with narrow use | Update-event can change attendees/details; calendar move is a power user edge case for v2+ |
| Watch/webhook resources | Real-time sync | Requires persistent HTTP server, channel registration, and renewal; incompatible with npx/STDIO model | Not applicable to this architecture |
| Multi-account support | Multiple Google identities | Requires credential multiplexing and account-selection logic in every tool; significantly increases complexity | Multi-tenant is handled at the caller level (Schico injects per-user env vars); each server instance is already single-user |

## Feature Dependencies

```
[OAuth2 Auth (env vars)]
    └──required-by──> [ALL tools] (nothing works without valid credentials)

[list-calendars]
    └──enables──> [list-events (calendarId selection)]
    └──enables──> [get-freebusy (calendarIds selection)]
    └──enables──> [search-events (calendarId selection)]

[list-events]
    └──provides-ids-for──> [get-event]
    └──provides-ids-for──> [update-event]
    └──provides-ids-for──> [delete-event]

[search-events]
    └──provides-ids-for──> [get-event]
    └──provides-ids-for──> [update-event]
    └──provides-ids-for──> [delete-event]

[create-event]
    └──depends-on──> [date.ts utility] (all-day vs timed format)
    └──depends-on──> [format.ts utility] (response formatting)

[update-event]
    └──depends-on──> [date.ts utility] (same date handling)
    └──requires──> [get-event OR list-events] (to obtain eventId first)

[get-freebusy]
    └──enhances──> [create-event] (check availability before booking)

[Startup credential validation]
    └──depends-on──> [list-calendars] (uses it as validation probe)
```

### Dependency Notes

- **All tools require auth:** The OAuth2 client is initialized once in `src/auth.ts` and passed to all tools. If credentials are invalid, no tool can function — this is why startup validation that exits immediately is critical.
- **eventId sources:** Agents need `list-events` or `search-events` before they can call `get-event`, `update-event`, or `delete-event`. These are always two-step workflows.
- **calendarId defaults to "primary":** All tools that accept `calendarId` must default to `"primary"` so the server works without explicitly calling `list-calendars` first.
- **date.ts utility is shared:** Both `create-event` and `update-event` need identical date normalization logic (all-day vs timed). Shared utility prevents divergence.
- **get-freebusy enhances create-event:** In agentic scheduling workflows, `get-freebusy` is called first to find a free slot, then `create-event` books it. They are independent tools but naturally compose.

## MVP Definition

### Launch With (v1)

The 8 tools defined in the PRD cover all essential operations. These are the minimum viable set.

- [x] `calendar_list_calendars` — prerequisite for all multi-calendar workflows
- [x] `calendar_list_events` — core read operation; date range filtering is required
- [x] `calendar_get_event` — full details with attendees and conference data
- [x] `calendar_search_events` — "find the meeting with X" is a universal ask
- [x] `calendar_get_freebusy` — scheduling without availability checking is half-baked
- [x] `calendar_create_event` — write access is the primary MCP value
- [x] `calendar_update_event` — partial update (patch semantics)
- [x] `calendar_delete_event` — completes CRUD; sends cancellation emails

### Add After Validation (v1.x)

- [ ] `respond-to-event` (RSVP accept/decline/tentative) — present in nspady's server, useful for assistants managing invitations; add when user feedback requests it
- [ ] `calendar_get_current_time` — convenience tool returning current time in calendar timezone; simple to add, helps agents avoid timezone confusion
- [ ] `list-colors` — returns valid event color options; low complexity, useful for agents that set event colors

### Future Consideration (v2+)

- [ ] Recurring event instance editing — high complexity, Google API edge cases; defer until patterns are clear
- [ ] Move event between calendars — low frequency, ownership transfer surprises; defer
- [ ] ACL / calendar sharing management — high risk, low frequency; requires explicit scope escalation

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| All 8 core tools (CRUD + search + freebusy) | HIGH | LOW-MEDIUM | P1 |
| Fail-fast credential validation | HIGH | LOW | P1 |
| All-day + timed event support | HIGH | LOW | P1 |
| Timezone-aware date handling | HIGH | LOW | P1 |
| Attendee management with invitation emails | HIGH | LOW | P1 |
| Partial update (patch semantics) | HIGH | LOW | P1 |
| >90% test coverage | HIGH | MEDIUM | P1 |
| Consistent `calendar_*` tool naming | MEDIUM | LOW | P1 |
| Truncated descriptions in list (context efficiency) | MEDIUM | LOW | P1 |
| npx one-liner / npm publish | HIGH | LOW | P1 |
| RSVP response tool | MEDIUM | LOW | P2 |
| get-current-time utility | LOW | LOW | P2 |
| list-colors utility | LOW | LOW | P2 |
| Recurring event instance editing | MEDIUM | HIGH | P3 |
| Move event | LOW | MEDIUM | P3 |
| ACL management | LOW | HIGH | P3 |

**Priority key:**
- P1: Must have for launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

## Competitor Feature Analysis

| Feature | nspady/google-calendar-mcp (most starred, 12 tools) | goldk3y/google-calendar-mcp (Smithery) | am2rican5/mcp-google-calendar | Our Approach |
|---------|--------------------------------------------------|--------------------------------------|-------------------------------|-------------|
| Core CRUD (list/get/create/update/delete) | Yes | Yes | Yes | Yes — P1 |
| Free/busy query | Yes | No | No | Yes — P1 |
| Search events | Yes | No | No | Yes — P1 |
| Multi-calendar support | Yes (multi-account too) | Yes | No | Yes (single-account, multi-calendar via calendarId) |
| RSVP / respond-to-event | Yes | No | No | P2 (post-v1) |
| get-current-time | Yes | No | No | P2 (post-v1) |
| list-colors | Yes | No | No | P2 (post-v1) |
| manage-accounts | Yes (multi-account) | No | No | Not planned — handled at caller level |
| Credential validation at startup | Not documented | Auth tools exposed | File-based credentials | Yes — P1, explicit fail-fast |
| Env-var-only auth (no JSON file) | No (uses JSON file) | OAuth flow tools | No (uses JSON file) | Yes — primary differentiator |
| Recurring events | Yes | No | No | No — out of scope v1 |
| Test coverage | Minimal | Minimal | Not documented | >90% — P1 differentiator |
| npx one-liner | Yes | Yes (Smithery) | No | Yes — P1 |

**Key observation:** The dominant competitor (nspady, 364 stars, 116 forks) uses a filesystem JSON credential file, making it single-user/desktop-only. Our env-var-only approach is explicitly designed for the multi-tenant web app case (Schico), which no existing implementation addresses well.

## Sources

- [nspady/google-calendar-mcp (GitHub, most starred)](https://github.com/nspady/google-calendar-mcp) — MEDIUM confidence (tool list via MCP hub, not source code)
- [goldk3y/google-calendar-mcp (GitHub)](https://github.com/goldk3y/google-calendar-mcp) — MEDIUM confidence
- [PulseMCP Google Calendar servers directory](https://www.pulsemcp.com/servers?q=google-calendar) — 21 implementations catalogued
- [Google Calendar API v3 Reference](https://developers.google.com/workspace/calendar/api/v3/reference) — HIGH confidence (official)
- [Composio Google Calendar MCP (20 tools list)](https://mcp.composio.dev/googlecalendar) — MEDIUM confidence
- [@sudomcp/google-calendar-mcp on npm](https://www.npmjs.com/package/@sudomcp/google-calendar-mcp) — MEDIUM confidence
- [@cocal/google-calendar-mcp on npm](https://www.npmjs.com/package/@cocal/google-calendar-mcp) — MEDIUM confidence

---
*Feature research for: Google Calendar MCP Server (@franciscpd/calendar-mcp-server)*
*Researched: 2026-03-19*
