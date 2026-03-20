# Phase 4: Package and Publish — Design Spec

**Date:** 2026-03-20
**Approach:** A — README first, CI/CD second, publish last
**Status:** Approved

## Overview

Package the Calendar MCP server for npm distribution. Create README (mirroring Gmail server pattern), version bump to 1.0.0, CI/CD workflows, and npm publish via GitHub Actions. 4 files total.

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `README.md` | Create | Project documentation |
| `package.json` | Modify | Version bump 0.1.0 → 1.0.0 |
| `.github/workflows/ci.yml` | Create | CI: build + test on push/PR to main |
| `.github/workflows/publish.yml` | Create | Publish: npm publish on tag v*.*.* |

## README Structure

Mirror Gmail MCP server README (`~/Projects/mcp-server-gmail/README.md`) with Calendar content.

### Sections

1. **Header** — Badges (CI status, npm version, MIT license) + one-liner description
2. **Quick Start** — `npx -y @franciscpd/calendar-mcp-server` + env var table
3. **Setup Guide** — 4-step OAuth2 setup:
   - Step 1: Create Google Cloud Project
   - Step 2: Enable Google Calendar API
   - Step 3: Create OAuth2 Credentials (scopes: `calendar.readonly` + `calendar.events`)
   - Step 4: Get Refresh Token via OAuth Playground
4. **Important: OAuth Consent Screen** — Dedicated section:
   - Test mode tokens expire after 7 days
   - Options: publish app OR add individual test users
   - Link to Google's consent screen documentation
5. **Configuration** — Pasteable JSON examples:
   - Claude Desktop (`claude_desktop_config.json`)
   - Cursor (MCP settings)
   - Generic MCP Client (bash env vars)
6. **Tools** — Table with all 8 tools:
   - `calendar_list_calendars` — List all calendars
   - `calendar_list_events` — List events in date range
   - `calendar_get_event` — Get full event details
   - `calendar_search_events` — Search events by text
   - `calendar_get_freebusy` — Check availability
   - `calendar_create_event` — Create a new event
   - `calendar_update_event` — Update an existing event
   - `calendar_delete_event` — Delete an event
7. **Development** — npm install, build, test, test:coverage, start
8. **License** — MIT

### Key Differences from Gmail README
- "Calendar API" instead of "Gmail API"
- Scopes: `https://www.googleapis.com/auth/calendar.readonly` + `https://www.googleapis.com/auth/calendar.events`
- OAuth Consent Screen warning section (new, not in Gmail README)
- 8 tools instead of 10
- Env var prefix: `GOOGLE_CALENDAR_` instead of `GMAIL_`

## CI/CD Workflows

### ci.yml

Identical to Gmail server pattern:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
      - run: npm test
```

### publish.yml

Identical to Gmail server pattern with OIDC provenance:

```yaml
name: Publish

on:
  push:
    tags:
      - 'v*.*.*'

jobs:
  publish:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          registry-url: https://registry.npmjs.org
      - run: npm ci
      - run: npm run build
      - run: npm test
      - run: npm publish --access public
```

Note: No `NODE_AUTH_TOKEN` needed — OIDC provenance via `id-token: write` handles authentication automatically (matching Gmail server pattern exactly).

## Version Bump

- From: `0.1.0`
- To: `1.0.0`
- Reason: All v1 features complete (8 tools, auth, infrastructure)

## Publish Flow

1. Commit README + version bump + workflows
2. Push to main
3. CI runs (build + test)
4. `git tag v1.0.0 && git push --tags`
5. Publish workflow runs automatically (build → test → npm publish)

## Success Criteria (from ROADMAP.md)

1. `npx -y @franciscpd/calendar-mcp-server` starts the server without a global install (PACK-01)
2. Test suite passes with >90% coverage (PACK-02) — already at 94%
3. README contains OAuth2 setup steps, OAuth consent screen warning, and config examples for Claude Desktop and Cursor (PACK-03)
4. Package published to npm as `@franciscpd/calendar-mcp-server` with correct bin entry and MIT license (PACK-04)

---

*Design spec for Phase 4: Package and Publish*
*Approved: 2026-03-20*
