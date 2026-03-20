# Phase 4: Package and Publish - Context

**Gathered:** 2026-03-20
**Status:** Ready for planning

<domain>
## Phase Boundary

Package the MCP server for npm distribution and create documentation. Anyone should be able to run `npx -y @franciscpd/calendar-mcp-server` with 3 env vars and have a working Google Calendar MCP integration. Includes README, version bump to 1.0.0, GitHub Actions CI/CD, and npm publish.

</domain>

<decisions>
## Implementation Decisions

### README Structure
- Concise and practical — focus on copy-paste experience
- Sections: Quick Start, Tools (table), OAuth2 Setup, OAuth Consent Screen Warning, Configuration (Claude Desktop + Cursor), Environment Variables, License
- Quick Start in under 30 seconds: env vars + npx command
- Tools section as a table: tool name + description (one-liner each)
- OAuth2 Setup: step-by-step guide using OAuth Playground
- Dedicated "Important: OAuth Consent Screen" section explaining test mode token expiry (7 days) and how to publish or add test users (PACK-03 requirement)
- Config examples for Claude Desktop (claude_desktop_config.json) and Cursor (PACK-04 requirement)

### Config Examples
- Claude Desktop: JSON config for claude_desktop_config.json with env vars and npx command
- Cursor: JSON config for Cursor MCP settings
- No other clients (Windsurf, etc.) for v1

### Version and Publishing
- Bump version from 0.1.0 to 1.0.0 — all v1 features complete (8 tools, auth, infra)
- GitHub Actions CI/CD workflow for automated npm publish on tags/releases
- Workflow: on tag push (v*) → build → test → npm publish
- NPM_TOKEN as GitHub secret

### Coverage and Tests
- Current coverage: 94.44% statements, 95.58% lines — already exceeds >90% requirement (PACK-02)
- No additional tests needed for this phase — focus on README and publish
- `prepublishOnly: "npm run build && npm test"` already in package.json

### Claude's Discretion
- Exact README wording and formatting
- GitHub Actions workflow details (Node version matrix, caching strategy)
- Badge selection for README (npm version, CI status, etc.)
- Exact config JSON format for Claude Desktop and Cursor

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` — PACK-01 through PACK-04 (all Phase 4 requirements)
- `.planning/PRD.md` — Quick Start section, tool descriptions, environment variables

### Existing Config
- `package.json` — Already has bin, files, license, prepublishOnly, engines, repository
- `tsup.config.ts` — Build config with shebang banner

### Reference Implementation
- `~/Projects/mcp-server-gmail/README.md` — Gmail MCP server README pattern to mirror
- `~/Projects/mcp-server-gmail/.github/workflows/` — CI/CD pattern if exists

### Phase Context
- `.planning/phases/01-foundation/01-CONTEXT.md` — Env var naming, startup output, error handling
- `.planning/phases/02-read-tools/02-CONTEXT.md` — Tool descriptions and parameter conventions
- `.planning/phases/03-write-tools/03-CONTEXT.md` — Write tool descriptions

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `package.json` — 90% ready (bin, files, license MIT, prepublishOnly, engines >=22, repository URL)
- `tsup.config.ts` — Build produces `dist/index.js` with shebang `#!/usr/bin/env node`
- `.planning/PRD.md` — Has Quick Start section, tool table, OAuth setup steps (can be adapted for README)

### Established Patterns
- Gmail MCP server (`~/Projects/mcp-server-gmail/`) — same architecture, README can mirror structure
- Coverage already at 94% — no test gaps to close

### Integration Points
- `package.json` version field — bump to 1.0.0
- `.github/workflows/` — new directory for CI/CD workflow
- `README.md` — new file at project root

</code_context>

<specifics>
## Specific Ideas

- README should mirror Gmail MCP server README for consistency across @franciscpd MCP servers
- OAuth Consent Screen warning is important — users get confused when tokens expire after 7 days in test mode
- Config examples should be directly pasteable (full JSON, not fragments)

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 04-package-and-publish*
*Context gathered: 2026-03-20*
