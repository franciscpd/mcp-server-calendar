# Phase 4: Package and Publish — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Package the Calendar MCP server so anyone can run `npx -y @franciscpd/calendar-mcp-server` with 3 env vars and have a working Google Calendar integration.

**Architecture:** Create README.md mirroring Gmail server pattern, bump version to 1.0.0, add CI/CD workflows (ci.yml + publish.yml), publish to npm via GitHub Actions on tag push.

**Tech Stack:** GitHub Actions, npm registry, OIDC provenance

**Spec:** `.planning/phases/04-package-and-publish/BRAINSTORM.md`
**Context:** `.planning/phases/04-package-and-publish/04-CONTEXT.md`
**Reference:** `~/Projects/mcp-server-gmail/README.md`, `~/Projects/mcp-server-gmail/.github/workflows/`

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `README.md` | Create | Project documentation — OAuth setup, tools, config examples |
| `package.json` | Modify | Version bump 0.1.0 → 1.0.0 |
| `.github/workflows/ci.yml` | Create | CI: build + test on push/PR to main |
| `.github/workflows/publish.yml` | Create | Publish: npm publish on tag v*.*.* |

---

### Task 1: Create README.md

**Files:**
- Create: `README.md`

- [ ] **Step 1: Create README.md with complete content**

Create `README.md`:

```markdown
# @franciscpd/calendar-mcp-server

[![CI](https://github.com/franciscpd/mcp-server-calendar/actions/workflows/ci.yml/badge.svg)](https://github.com/franciscpd/mcp-server-calendar/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@franciscpd/calendar-mcp-server)](https://www.npmjs.com/package/@franciscpd/calendar-mcp-server)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server for Google Calendar. Read, search, create, update, and delete calendar events, check availability, and list calendars — powered by 3 environment variables.

## Quick Start

```bash
npx -y @franciscpd/calendar-mcp-server
```

Set these environment variables:

| Variable | Description |
|----------|-------------|
| `GOOGLE_CALENDAR_CLIENT_ID` | OAuth2 client ID from Google Cloud Console |
| `GOOGLE_CALENDAR_CLIENT_SECRET` | OAuth2 client secret |
| `GOOGLE_CALENDAR_REFRESH_TOKEN` | OAuth2 refresh token (see [Setup Guide](#setup-guide)) |

## Setup Guide

### 1. Create a Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or select an existing one)
3. Note your project name for the next steps

### 2. Enable the Google Calendar API

1. Navigate to **APIs & Services** → **Library**
2. Search for "Google Calendar API"
3. Click **Enable**

### 3. Create OAuth2 Credentials

1. Navigate to **APIs & Services** → **Credentials**
2. Click **Create Credentials** → **OAuth client ID**
3. If prompted, configure the **OAuth consent screen**:
   - User type: **External** (or Internal for Workspace)
   - Add the scopes:
     - `https://www.googleapis.com/auth/calendar.readonly`
     - `https://www.googleapis.com/auth/calendar.events`
   - Add your email as a test user
4. Application type: **Web application**
5. Add `https://developers.google.com/oauthplayground` as an authorized redirect URI
6. Save your **Client ID** and **Client Secret**

### 4. Get a Refresh Token

1. Go to [Google OAuth2 Playground](https://developers.google.com/oauthplayground)
2. Click the ⚙️ gear icon (top right) and check **Use your own OAuth credentials**
3. Enter your **Client ID** and **Client Secret**
4. In the left panel, find **Google Calendar API v3** and select:
   - `https://www.googleapis.com/auth/calendar.readonly`
   - `https://www.googleapis.com/auth/calendar.events`
5. Click **Authorize APIs** and grant access
6. Click **Exchange authorization code for tokens**
7. Copy the **Refresh token**

## Important: OAuth Consent Screen

If your OAuth consent screen is in **Testing** mode, refresh tokens expire after **7 days**. To avoid this:

- **Option A:** Publish your app (set status to "In production" in the OAuth consent screen settings). No Google review is needed for apps used only by you.
- **Option B:** Add specific Google accounts as test users in the OAuth consent screen settings. Tokens for test users still expire after 7 days, but you can re-authorize.

For personal use, **Option A** is recommended — publish the app so tokens don't expire.

See [Google's OAuth consent screen documentation](https://support.google.com/cloud/answer/10311615) for details.

## Configuration

### Claude Desktop

Add to your `claude_desktop_config.json`:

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

### Cursor

Add to your Cursor MCP settings:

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

### Generic MCP Client

```bash
GOOGLE_CALENDAR_CLIENT_ID=your-client-id \
GOOGLE_CALENDAR_CLIENT_SECRET=your-client-secret \
GOOGLE_CALENDAR_REFRESH_TOKEN=your-refresh-token \
npx -y @franciscpd/calendar-mcp-server
```

The server communicates over **stdio** using the MCP protocol.

## Tools

| Tool | Description |
|------|-------------|
| `calendar_list_calendars` | List all calendars with id, name, timezone, color, and access role |
| `calendar_list_events` | List events from a calendar within a date range (default: next 7 days) |
| `calendar_get_event` | Get full event details including attendees, recurrence, and reminders |
| `calendar_search_events` | Search events by text across summaries, descriptions, and locations |
| `calendar_get_freebusy` | Check free/busy availability for one or more calendars |
| `calendar_create_event` | Create a new calendar event (timed or all-day) |
| `calendar_update_event` | Update an existing event (partial update — only specified fields change) |
| `calendar_delete_event` | Delete a calendar event |

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Start the server
npm start
```

## License

MIT
```

- [ ] **Step 2: Verify README renders correctly**

Run: `cat README.md | head -5`
Expected: Shows the header with package name.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: add README with OAuth setup, tools, and config examples"
```

---

### Task 2: Version Bump to 1.0.0

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Bump version in package.json**

Change line 3 of `package.json`:
- From: `"version": "0.1.0",`
- To: `"version": "1.0.0",`

- [ ] **Step 2: Verify build still works**

Run: `npm run build && npm test`
Expected: Build succeeds, all 123 tests pass.

- [ ] **Step 3: Commit**

```bash
git add package.json
git commit -m "chore: bump version to 1.0.0"
```

---

### Task 3: CI Workflow

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Create CI workflow**

```bash
mkdir -p .github/workflows
```

Create `.github/workflows/ci.yml`:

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

- [ ] **Step 2: Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: add CI workflow for build and test"
```

---

### Task 4: Publish Workflow

**Files:**
- Create: `.github/workflows/publish.yml`

- [ ] **Step 1: Create publish workflow**

Create `.github/workflows/publish.yml`:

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

- [ ] **Step 2: Commit**

```bash
git add .github/workflows/publish.yml
git commit -m "ci: add publish workflow for npm release on tags"
```

---

## Task Dependency Graph

```
Task 1 (README.md)      — independent
Task 2 (version bump)   — independent
Task 3 (ci.yml)         — independent
Task 4 (publish.yml)    — independent
```

All 4 tasks are independent — no dependencies between them.

---

## Success Criteria Verification

| Criteria | Verified In |
|----------|-------------|
| Published to npm as `@franciscpd/calendar-mcp-server` with bin entry (PACK-01) | Task 4 publish workflow + existing package.json bin entry |
| Works via `npx -y @franciscpd/calendar-mcp-server` without global install (PACK-02) | package.json bin entry (existing) + README Quick Start |
| Test suite passes with >90% coverage (PACK-03) | Existing 94% coverage, verified in Task 2 step 2 |
| README contains OAuth2 setup, consent screen warning, config for Claude Desktop + Cursor (PACK-04) | Task 1 README content |
