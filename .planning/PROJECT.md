# Calendar MCP Server

## What This Is

A Model Context Protocol (MCP) server for Google Calendar. Lets AI agents read, search, create, update, and delete calendar events, check availability, and list calendars — powered by 3 environment variables. Multi-tenant compatible: credentials are injected via environment variables, not filesystem JSON files. Designed for web applications like Schico where each user has their own OAuth tokens.

## Core Value

AI agents can manage a user's Google Calendar through a simple, reliable MCP interface that works with any MCP client via `npx -y @franciscpd/calendar-mcp-server`.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] OAuth2 authentication via 3 env vars (CLIENT_ID, CLIENT_SECRET, REFRESH_TOKEN)
- [ ] Credential validation at startup with fail-fast on invalid/missing vars
- [ ] 8 calendar tools: list-calendars, list-events, get-event, search-events, get-freebusy, create-event, update-event, delete-event
- [ ] All-day and timed event support with timezone awareness
- [ ] Partial update for events (only specified fields change)
- [ ] Attendee management with automatic Google invitation emails
- [ ] Free/busy availability checking across multiple calendars
- [ ] STDIO transport with valid JSON-RPC framing
- [ ] npm-publishable package (`@franciscpd/calendar-mcp-server`)
- [ ] Unit tests with >90% coverage (mocked Google API)
- [ ] README with setup instructions and config examples

### Out of Scope

- Web/SSE transport — STDIO only, matching Gmail server pattern
- OAuth token generation flow — users bring their own refresh token
- Recurring event management (editing individual instances) — too complex for v1
- Push notifications / webhooks — polling via tools is sufficient
- Calendar sharing/ACL management — read existing access only

## Context

- Architecture mirrors `@franciscpd/gmail-mcp-server` (same auth pattern, project structure, build tooling)
- Uses the same Google Cloud project as the Gmail server — just enable Calendar API and add calendar scopes
- Target scopes: `calendar.readonly` + `calendar.events`
- Google Calendar API v3 via `googleapis` npm package
- Designed for integration with Schico's `McpClientService` which injects env vars per user

## Constraints

- **Stack**: TypeScript, Node.js >=22, `googleapis`, `@modelcontextprotocol/sdk`, tsup, vitest
- **Transport**: STDIO only (no HTTP/SSE)
- **Auth**: Environment variables only (no filesystem credential files)
- **Package**: `@franciscpd/calendar-mcp-server` on npm, MIT license
- **Architecture**: Must mirror Gmail server structure (`src/auth.ts`, `src/tools/*.ts`, `src/utils/*.ts`)

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Mirror Gmail server architecture | Consistency across MCP servers, proven pattern | -- Pending |
| Env vars only (no credential files) | Multi-tenant support for Schico | -- Pending |
| Node >=22 | Match Gmail server, modern runtime features | -- Pending |
| 8 tools covering full CRUD + search + freebusy | Covers all common calendar operations | -- Pending |

---
*Last updated: 2026-03-19 after initialization*
