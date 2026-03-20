# PRD: @franciscpd/calendar-mcp-server

**Date:** 2026-03-19
**Author:** Francis Oliveira
**Status:** Draft
**Reference:** `@franciscpd/gmail-mcp-server` (same architecture)

## Overview

A Model Context Protocol (MCP) server for Google Calendar. Read, search, create, update, and delete calendar events, check availability, and list calendars — powered by 3 environment variables.

Multi-tenant compatible: credentials are injected via environment variables, not filesystem JSON files. Designed for web applications like Schico where each user has their own OAuth tokens.

## Quick Start

```bash
GOOGLE_CALENDAR_CLIENT_ID=your-client-id \
GOOGLE_CALENDAR_CLIENT_SECRET=your-client-secret \
GOOGLE_CALENDAR_REFRESH_TOKEN=your-refresh-token \
npx -y @franciscpd/calendar-mcp-server
```

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `GOOGLE_CALENDAR_CLIENT_ID` | OAuth2 client ID from Google Cloud Console | Yes |
| `GOOGLE_CALENDAR_CLIENT_SECRET` | OAuth2 client secret | Yes |
| `GOOGLE_CALENDAR_REFRESH_TOKEN` | OAuth2 refresh token | Yes |

Uses the same Google Cloud project as `@franciscpd/gmail-mcp-server`. Just add the Calendar API and calendar scopes.

## Google Cloud Setup

1. **Enable Google Calendar API** in your existing Google Cloud project (APIs & Services > Library > "Google Calendar API" > Enable)
2. **Add calendar scopes** to your OAuth consent screen:
   - `https://www.googleapis.com/auth/calendar.readonly`
   - `https://www.googleapis.com/auth/calendar.events`
3. **Get a refresh token** via [OAuth2 Playground](https://developers.google.com/oauthplayground) with the calendar scopes above
4. Use the same Client ID and Client Secret from your Gmail MCP server setup

## Tools

| Tool | Description | Params |
|------|-------------|--------|
| `calendar_list_calendars` | List all calendars the user has access to | None |
| `calendar_list_events` | List events from a calendar within a date range | `calendarId?` (default: "primary"), `timeMin?`, `timeMax?`, `maxResults?` (default: 10) |
| `calendar_get_event` | Get full event details by ID | `calendarId?`, `eventId` (required) |
| `calendar_search_events` | Search events by text query | `calendarId?`, `query` (required), `timeMin?`, `timeMax?`, `maxResults?` (default: 10) |
| `calendar_get_freebusy` | Check free/busy availability | `timeMin` (required), `timeMax` (required), `calendarIds?` (default: ["primary"]) |
| `calendar_create_event` | Create a new calendar event | `calendarId?`, `summary` (required), `start` (required), `end` (required), `description?`, `location?`, `attendees?` (string[]) |
| `calendar_update_event` | Update an existing event | `calendarId?`, `eventId` (required), `summary?`, `start?`, `end?`, `description?`, `location?`, `attendees?` |
| `calendar_delete_event` | Delete a calendar event | `calendarId?`, `eventId` (required) |

### Tool Details

#### calendar_list_calendars
Returns all calendars: id, summary (name), primary flag, timezone, color.

#### calendar_list_events
Lists events within a date range. Default: next 7 days from now.
- `timeMin` / `timeMax`: ISO 8601 datetime strings
- Returns: id, summary, start, end, location, description (truncated), attendees count, status, hangout link

#### calendar_get_event
Full event details including complete description, all attendees with RSVP status, recurrence rules, reminders, attachments metadata.

#### calendar_search_events
Free-text search across event summaries, descriptions, locations, and attendee names.

#### calendar_get_freebusy
Returns busy time slots for one or more calendars. Useful for finding meeting times.

#### calendar_create_event
Creates an event. Date format for `start`/`end`:
- All-day: `"2026-03-20"` (date string)
- Timed: `"2026-03-20T14:00:00-03:00"` (ISO 8601 with timezone)

If `attendees` provided, Google sends invitation emails automatically.

#### calendar_update_event
Partial update — only specified fields are changed. Omitted fields remain unchanged.

#### calendar_delete_event
Permanently deletes the event. If the event has attendees, Google sends cancellation emails.

## Technical Architecture

### Stack
- **Runtime:** Node.js (>=18)
- **Language:** TypeScript
- **Google API:** `googleapis` npm package (Google Calendar API v3)
- **MCP SDK:** `@modelcontextprotocol/sdk`
- **Transport:** STDIO

### Authentication Flow
1. On startup, validate all 3 env vars are present
2. Create OAuth2 client with client_id + client_secret
3. Set refresh_token on the client
4. Perform a test API call (list calendars) to validate credentials
5. If validation fails, exit with clear error message
6. If valid, log authenticated user email and start MCP server on STDIO

### Project Structure
```
src/
  index.ts          — Entry point, env validation, server setup
  auth.ts           — OAuth2 client creation and validation
  tools/
    list-calendars.ts
    list-events.ts
    get-event.ts
    search-events.ts
    get-freebusy.ts
    create-event.ts
    update-event.ts
    delete-event.ts
  utils/
    date.ts         — Date parsing and timezone helpers
    format.ts       — Event formatting for readable output
```

### Error Handling
- Missing env vars: exit immediately with descriptive error
- Invalid credentials: exit with "Failed to validate credentials" + specific Google error
- API errors during tool calls: return error in MCP tool result (don't crash the server)
- Rate limiting: return friendly message suggesting retry

### Testing
- Unit tests for each tool (mock Google API responses)
- Integration test for auth flow
- CI via GitHub Actions

### NPM Package
- **Name:** `@franciscpd/calendar-mcp-server`
- **Bin:** `calendar-mcp-server`
- **License:** MIT
- **Repository:** `github:franciscpd/mcp-server-calendar`

## Configuration Examples

### Claude Desktop / Cursor
```json
{
  "mcpServers": {
    "google-calendar": {
      "command": "npx",
      "args": ["-y", "@franciscpd/calendar-mcp-server"],
      "env": {
        "GOOGLE_CALENDAR_CLIENT_ID": "your-client-id",
        "GOOGLE_CALENDAR_CLIENT_SECRET": "your-client-secret",
        "GOOGLE_CALENDAR_REFRESH_TOKEN": "your-refresh-token"
      }
    }
  }
}
```

### Schico (McpServerSeeder)
Schico injects env vars dynamically per user via `McpClientService`. The seeder only defines the server config and tool permissions. See the Schico design spec for details.

## Success Criteria

1. Server starts with valid credentials and logs authenticated user
2. Server exits cleanly with descriptive error on invalid/missing credentials
3. All 8 tools work correctly with Google Calendar API v3
4. All-day and timed events handled correctly
5. Timezone-aware: respects calendar timezone settings
6. Works via `npx -y @franciscpd/calendar-mcp-server`
7. Tests pass with >90% coverage
8. Published to npm and installable
