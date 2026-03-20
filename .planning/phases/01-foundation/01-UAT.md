---
status: complete
phase: 01-foundation
source: ROADMAP.md success criteria, BRAINSTORM.md spec
started: 2026-03-20T02:45:00Z
updated: 2026-03-20T03:05:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Cold Start Smoke Test
expected: Executar `npm run build` seguido de `node dist/index.js` sem variáveis de ambiente. O servidor deve sair com exit code 1, imprimir no stderr uma mensagem listando as 3 variáveis em falta. Nenhum output no stdout.
result: pass

### 2. Missing Env Vars — Mensagem Descritiva
expected: Executar `node dist/index.js` sem env vars. A mensagem de erro deve listar CADA variável em falta numa linha separada (formato bullet list), incluir "Set these variables and restart", e NÃO conter valores de credenciais.
result: pass

### 3. Credenciais Válidas — Startup no stderr
expected: Executar com credenciais OAuth2 válidas. O servidor deve imprimir no stderr "Calendar MCP Server started" e "Authenticated as user@email.com". Nenhum output no stdout. Shutdown gracioso com SIGTERM.
result: pass
note: Fixed during UAT — maxResults:1 returned non-primary calendar. Changed to maxResults:10 with primary filter.

### 4. Erro de Tool — Resposta MCP sem Crash
expected: safeToolHandler wraps errors as MCP error responses with isError:true. Server never crashes on API errors.
result: pass
note: Verified via 13 unit tests in errors.test.ts (all pass)

### 5. All-Day End Date — Exclusive-End Correto
expected: calculateAllDayEnd('2026-03-20') returns '2026-03-21'. Handles month/year boundaries and leap years.
result: pass
note: Verified via 4 unit tests in date.test.ts (all pass)

### 6. Token Refresh Mutex
expected: refreshAccessToken is wrapped with async-mutex. The function on auth client differs from the original mock.
result: pass
note: Verified via unit test in client.test.ts (passes)

## Summary

total: 6
passed: 6
issues: 0
pending: 0
skipped: 0

## Gaps

[none]
