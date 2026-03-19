# Stack Research

**Domain:** Google Calendar MCP server (TypeScript, Node.js, STDIO transport)
**Researched:** 2026-03-19
**Confidence:** HIGH — versions verified against npm registry; patterns verified against production Gmail sibling server

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Node.js | >=22 | Runtime | Matches Gmail server contract. Native ESM, `node:` protocol, `structuredClone`, async iterator support without polyfills. LTS until April 2027. |
| TypeScript | ^5.9.3 | Type safety | Latest stable. `isolatedModules`, strict mode, `ES2024` target. Required peer with tsup. Identical to Gmail server. |
| `@modelcontextprotocol/sdk` | ^1.27.1 | MCP protocol implementation | Official Anthropic SDK. `McpServer` class + `StdioServerTransport` are the only production-supported STDIO path. No alternatives. |
| `googleapis` | ^171.4.0 | Google Calendar API v3 client | Official Google Node.js client. Typed `calendar_v3.Calendar` interface. Auto-handles pagination, retries, and auth token refresh via the auth client. Used identically in nspady/google-calendar-mcp and every serious Calendar MCP implementation. |
| `google-auth-library` | ^10.6.2 | OAuth2 token lifecycle | Low-level OAuth2 client (`OAuth2Client`) that `googleapis` delegates to. Explicit import is necessary to type `auth` and wrap `refreshAccessToken` with mutex. Identical version in Gmail server. |
| `zod` | ^4.3.6 | Tool input schema validation | Peer dependency of `@modelcontextprotocol/sdk` 1.x (SDK imports from `zod/v4`). Required for `server.tool()` inputSchema. Must be installed as a direct dependency so the host project controls the version. |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `async-mutex` | ^0.5.0 | Serialize concurrent token refresh calls | Required. `OAuth2Client.refreshAccessToken` can be called concurrently when multiple tools fire in parallel; without the mutex, race conditions produce 401 errors. Pattern lifted directly from Gmail server `src/auth/client.ts`. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| tsup | ^8.5.1 | Bundle to single ESM file with shebang | `format: ['esm']`, `target: 'es2024'`, `banner: { js: '#!/usr/bin/env node' }`. Produces the `dist/index.js` that `npx` runs. No `dts: true` needed for a CLI binary. |
| vitest | ^4.1.0 | Unit test runner | Native ESM support, fast cold start, `vi.mock()` for mocking googleapis. Matches Gmail server. |
| `@vitest/coverage-v8` | ^4.1.0 | V8 coverage instrumentation | Must match vitest version exactly. Provides `--coverage` flag used in `test:coverage` script. |
| `@types/node` | ^25.5.0 | Node.js type definitions | Latest version. Required for `process.env`, `process.stdin/stdout`, `node:module`. Must cover Node 22 APIs. |

## Installation

```bash
# Core runtime dependencies
npm install @modelcontextprotocol/sdk googleapis google-auth-library zod async-mutex

# Dev dependencies
npm install -D typescript tsup vitest @vitest/coverage-v8 @types/node
```

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| `googleapis` v171 | `@googleapis/calendar` (per-service package) | Only if bundle size is critical and you want a smaller install. Per-service packages have identical API surface but lag the monorepo for type updates. Not worth the divergence from Gmail server. |
| `@modelcontextprotocol/sdk` McpServer | Manual JSON-RPC framing over stdio | Never. The SDK handles protocol versioning, capability negotiation, and error framing. Writing this by hand is a maintenance trap. |
| `google-auth-library` OAuth2Client | `googleapis` built-in auth shortcut | The shortcut (`google.auth.OAuth2`) is an alias for the same class. Use explicit `OAuth2Client` import to get full TypeScript types and to enable the mutex wrap pattern. |
| `zod` v4 (latest) | `zod` v3 | Use v3 only if other project deps haven't migrated to v4. MCP SDK 1.27.x imports from `zod/v4` internally and maintains backwards compat with Zod 3.25+, but shipping v4 directly is cleaner. |
| `async-mutex` | Manual promise queue | Only for very simple single-tool servers. Once multiple tools share the same auth client, a proper mutex is required. |
| `tsup` | `tsc` + `esbuild` separately | `tsup` wraps esbuild with the right defaults. Using `tsc` alone does not produce a single-file bundle with shebang. `esbuild` alone loses TypeScript type checking during build. |
| `vitest` | `jest` | Jest requires manual ESM configuration (`--experimental-vm-modules`) with Node 22 ESM projects. Vitest is native ESM. No contest. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `node-fetch` / `axios` for Google API calls | `googleapis` already uses `gaxios` internally. Adding a separate HTTP client creates double dependency and bypasses auth token injection. | `googleapis` calendar client methods |
| `dotenv` | The project injects credentials via env vars set by the MCP client host (e.g. Schico's `McpClientService`). Loading a `.env` file at runtime conflicts with multi-tenant injection and creates a footgun where local dev values leak into production. | Document env var names in README; let the host inject them. |
| `@google-cloud/local-auth` or `google-auth-library` `authenticate()` flow | These helpers launch a browser OAuth flow, incompatible with headless STDIO servers. They also write credential files to disk, which breaks multi-tenant env-var-only design. | `OAuth2Client` with explicit `setCredentials({ refresh_token })` |
| `google-calendar-simple-api` (Python wrapper) | Wrong ecosystem (Python). Listed here because web search surfaces it prominently when researching Calendar APIs. | `googleapis` Node.js client |
| CommonJS (`"type": "commonjs"` or `.cjs` output) | Node 22 and the MCP SDK are ESM-native. CJS interop with ESM creates subtle import order bugs. tsup shebang injection only works cleanly with ESM output. | `"type": "module"` in package.json, ESM output from tsup |
| `zod` v2 or older | MCP SDK 1.x peer dep requires Zod 3.25+. Any version below 3.25 will produce runtime errors when MCP SDK tries `import from 'zod/v4'`. | `zod` ^4.3.6 |

## Stack Patterns by Variant

**If adding a second transport (HTTP/SSE) in future:**
- Add `StreamableHTTPServerTransport` from the same `@modelcontextprotocol/sdk` package
- The `McpServer` instance is transport-agnostic — just call `server.connect(differentTransport)`
- No additional dependencies needed

**If Google Cloud project scopes need to be wider than `calendar.readonly` + `calendar.events`:**
- The same `googleapis` package covers all Google APIs
- Just add scopes to the OAuth consent screen and re-generate the refresh token
- No code changes required

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| `@modelcontextprotocol/sdk` ^1.27.1 | `zod` ^4.3.6 (or >=3.25) | SDK 1.17.5+ internally imports `zod/v4`. Install zod as direct dep to control version. |
| `googleapis` ^171.4.0 | `google-auth-library` ^10.6.2 | googleapis 171.x lists google-auth-library 9.x-10.x as peer. 10.6.2 is safe. |
| `tsup` ^8.5.1 | `typescript` ^5.9.3 | tsup 8.x requires TypeScript 5.x. Both are latest stable. |
| `vitest` ^4.1.0 | `@vitest/coverage-v8` ^4.1.0 | Must be identical semver range. Mismatched minor versions cause `coverage provider not found` errors. |
| Node.js >=22 | `"type": "module"` package.json | Node 22 fully supports top-level await and ESM. `>=18` would work but `>=22` is specified by project constraint and Gmail server. |

## Sources

- npm registry `@modelcontextprotocol/sdk` latest — version 1.27.1 confirmed (HIGH confidence)
- npm registry `googleapis` latest — version 171.4.0 confirmed (HIGH confidence)
- npm registry `google-auth-library` latest — version 10.6.2 confirmed (HIGH confidence)
- npm registry `zod` latest — version 4.3.6 confirmed (HIGH confidence)
- npm registry `tsup` latest — version 8.5.1 confirmed (HIGH confidence)
- npm registry `vitest` latest — version 4.1.0 confirmed (HIGH confidence)
- npm registry `@vitest/coverage-v8` latest — version 4.1.0 confirmed (HIGH confidence)
- npm registry `@types/node` latest — version 25.5.0 confirmed (HIGH confidence)
- npm registry `async-mutex` latest — version 0.5.0 confirmed (HIGH confidence)
- `/home/franciscpd/Projects/mcp-server-gmail/package.json` — reference implementation verified (HIGH confidence)
- `/home/franciscpd/Projects/mcp-server-gmail/src/` — auth pattern, server pattern, tool pattern verified (HIGH confidence)
- `https://github.com/nspady/google-calendar-mcp` — ecosystem cross-reference; confirms googleapis 171.x + MCP SDK 1.27.x + zod 4.x stack (MEDIUM confidence)
- MCP SDK Zod v4 compatibility issue #1429 — confirms zod/v4 import requirement from SDK 1.17.5+ (MEDIUM confidence)

---
*Stack research for: Google Calendar MCP server*
*Researched: 2026-03-19*
