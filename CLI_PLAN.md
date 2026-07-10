# xero-cli — Implementation Plan

Plan for a standalone `xero-cli` built from this repo. Read-only planning
document; nothing here has been implemented.

## 1. Repo context (what we are building on)

- **This is a fork.** `origin` is `joeswann/xero-mcp`, `upstream` is
  `XeroAPI/xero-mcp-server`. README declares "86 commits ahead, 89 behind";
  package.json still carries the upstream identity (`@xeroapi/xero-mcp-server`,
  author "Xero"). Divergence is real and load-bearing: the fork adds the OAuth2
  auth-code flow with refresh-token cache (`~/.xero-tokens.json`), payroll
  timesheets, repeating invoices, invoice history, contact persons, and online
  invoice URLs. None of that is in upstream.
- **Drift verdict.** We are already far enough ahead that clean upstream merges
  are unlikely; the value of staying mergeable is low. But the fork still tracks
  upstream's *architecture* (handler/tool split), and that architecture is
  exactly what makes a CLI cheap. So: keep the architecture, do NOT re-import
  from upstream, and add the CLI as a new sibling entry point without touching
  the handler layer. The CLI rides the same seam upstream uses for MCP.

## 2. Architecture assessment — the seam is already clean

The codebase has a two-layer split that is ideal for a second front-end:

```
 src/clients/xero-client.ts      auth + token cache + XeroClient singleton  (SDK-free)
 src/handlers/*.handler.ts       business logic, call xeroClient, return
                                 XeroClientResponse<T> = {result,error,isError} (SDK-free)
 src/tools/*/**.tool.ts          MCP wrappers: zod schema + description +
                                 handler that formats {content:[{type:"text"}]}  (SDK-coupled)
 src/tools/tool-factory.ts       registers every tool on the McpServer          (SDK-coupled)
 src/index.ts                    stdio transport bootstrap                        (SDK-coupled)
```

Key facts verified by reading the code:

- **Handlers are MCP-agnostic.** e.g. `list-xero-invoices.handler.ts` imports
  only `xeroClient`, `xero-node` types, and local helpers; it returns
  `XeroClientResponse<Invoice[]>`. No `@modelcontextprotocol/sdk` import
  anywhere under `src/handlers/`. This is the layer the CLI should call.
- **MCP coupling is confined** to `.tool.ts` files, `tool-factory.ts`,
  `server/xero-mcp-server.ts`, `index.ts`, and the `ToolDefinition` type. The
  `.tool.ts` files do two jobs: declare a zod input shape, and stringify the
  handler result into MCP `content` blocks. Only the first job (the schema) is
  reusable for a CLI; the text formatting is MCP-flavoured and should not be
  reused verbatim.
- **Auth is self-contained** in `xero-client.ts`. It reads
  `XERO_CLIENT_ID` / `XERO_CLIENT_SECRET` (and optional
  `XERO_CLIENT_BEARER_TOKEN`) from env, loads `~/.xero-tokens.json`
  (override via `XERO_TOKEN_PATH`), and picks one of three strategies at module
  load: **AuthCode** (client id+secret + stored refresh token — the primary
  path), **Bearer** (static token), **CustomConnections** (client-credentials
  grant). `AuthCodeXeroClient.authenticate()` refreshes when the access token is
  within 60s of expiry and rewrites the cache file (mode `0600`). Every handler
  calls `xeroClient.authenticate()` first, so refresh is transparent to any
  caller — including a CLI. The one-time browser consent flow lives in
  `src/auth-setup.ts` (local server on port 5174, writes the token cache).

**Decision: wrap the existing handlers; do NOT extract a new shared client
layer.** The handler layer already *is* the shared layer. Extracting a parallel
client would duplicate ~40 handlers and guarantee drift. The CLI becomes a third
front-end (`src/cli/`) that imports handlers directly, exactly as the MCP tools
do. Risk of coupling to `xero-node` return types is accepted — the MCP tools
carry that same coupling today.

## 3. Recommended shape

### 3.1 Command structure — domain groups, not CRUD folders

The repo organises tools by verb (`list/get/create/update/delete`); a CLI is
friendlier organised by **domain**, with the verb as the subcommand:

```
xero <domain> <action> [flags]

xero invoices list --contact <id> --page 1
xero invoices create --contact <id> --line '<json>' --type ACCREC
xero invoices void --id <id>
xero contacts list --search "acme"
xero contacts update --id <id> --email new@x.com
xero payroll timesheets list
xero reports profit-and-loss --from 2026-01-01 --to 2026-06-30
xero accounts list
xero tracking categories list
```

Domains: `invoices`, `contacts`, `credit-notes`, `bank-transactions`,
`payments`, `items`, `quotes`, `manual-journals`, `tracking`, `accounts`,
`tax-rates`, `org`, `reports`, `payroll` (with `employees`, `leave`,
`timesheets` sub-groups).

### 3.2 Escape hatch — ship it first

With 56 tools, hand-authoring 56 command surfaces is the bulk of the work and
most of them are low-frequency. **Ship a generic passthrough on day one**, then
promote high-value commands to first-class ergonomics incrementally:

```
xero api <tool-name> --args '<json>'
# xero api list-invoices --args '{"page":1}'
# xero api void-invoice --args '{"invoiceId":"..."}'
```

`xero api` builds a name→handler registry mechanically (one map, mirroring
`tool-factory.ts`), validates `--args` against the tool's existing zod schema,
invokes the handler, and prints the raw `result`. This gives **100% tool
coverage for near-zero code**, and every first-class command added later is pure
ergonomics on top. Recommended, and the reason the first-class command set can
start small (invoices, contacts, reports — the daily-driver trio).

### 3.3 Arg parsing — zero new runtime deps

package.json runtime deps are `@modelcontextprotocol/sdk`, `dotenv`,
`openid-client`, `xero-node`, `zod`. **Do not add a CLI framework.** Two viable
options, both dep-free:

1. **Node `node:util` `parseArgs`** (stable in Node 18.3+; the repo already
   targets Node 18+). Handles `--flag value`, booleans, positionals. Enough for
   `<domain> <action> --flags`. **Preferred** — it is in the stdlib and needs no
   install.
2. If subcommand routing with `parseArgs` gets unwieldy, add `commander`
   (single small dep) — but only if the ergonomics genuinely demand it. Default
   to no dep.

Reuse the existing **zod schemas** for validation: each command parses flags
into an object and runs it through the tool's schema before calling the handler,
so validation logic is never duplicated.

### 3.4 Auth & config strategy

**Keep auth exactly as it works today. No new auth mechanism.**

- **Reuse `xero-client.ts` unchanged.** The CLI inherits all three auth
  strategies and the refresh-on-expiry cache for free. No auth code is written
  for the CLI.
- **Credentials come from env, as they do now:** `XERO_CLIENT_ID` /
  `XERO_CLIENT_SECRET` (and optional `XERO_CLIENT_BEARER_TOKEN`), loaded via
  `dotenv` (`.env`) or the ambient environment. Whatever mechanism already
  supplies these to the MCP server supplies them to the CLI. The CLI does not
  introduce, require, or wrap any secret manager.
- **Token cache.** `~/.xero-tokens.json` (mode `0600`, override via
  `XERO_TOKEN_PATH`) already holds the
  refresh token; once `auth-setup` has run, day-to-day commands need only the
  client id/secret to refresh. Surface a first-class `xero auth` command that
  shells to the existing `auth-setup.ts` flow, plus `xero auth status` (print
  tenant id + token expiry from the cache without hitting the network).
- **Never** print tokens or write secrets to stdout/logs. `--json` output is the
  handler `result` only.

### 3.5 Output format

- **Human-readable default.** A small formatter per domain (or a generic
  key/value + table printer) turns the handler `result` into aligned text.
  Reuse the field selection already encoded in the `.tool.ts` files as a
  reference for which fields matter, but render as tables, not MCP text blocks.
- **`--json` flag** prints `JSON.stringify(result, null, 2)` — the raw
  `xero-node` object. This is the format `xero api` uses by default (machine
  consumers are its main audience).
- **Errors:** handlers return `{isError:true,error}`; the CLI prints `error` to
  stderr and exits non-zero. No stack traces unless `--debug`.

### 3.6 Build & install

- **pnpm 11.x**, matching consultancy standard. Add `packageManager` pin and
  `.tool-versions` if not present (currently the repo uses npm scripts; migrate
  the CLI's own scripts to pnpm without disturbing the MCP build).
- Add a `cli` build target: `tsc` already emits `dist/`; point a new
  `bin` entry `xero` at `dist/cli/index.js` (alongside the existing MCP
  `bin`). Keep the MCP `bin` intact so the fork still works as an MCP server.
- **Bin shim in `~/bin`.** A `~/bin/xero` shim that execs
  `node <repo>/dist/cli/index.js "$@"`, so the CLI is on PATH without a global
  npm install. Mirrors Joe's other `~/bin` tools. It sources the same env the
  MCP server uses (e.g. the project `.env`); no secret-manager wrapper.
- Keep files **under ~200 lines**, **arrow functions**, **`type` over
  `interface`**, minimal comments (per house style).

## 4. Implementation checklist

1. Add `src/cli/registry.ts`: build a `Record<string, ToolDefinition>` by
   importing the existing tool arrays (`ListTools`, `GetTools`, `CreateTools`,
   `UpdateTools`, `DeleteTools`) and mapping `tool.name → tool` — reuse, do not
   re-declare. Gives name→{schema,handler-equivalent}. (Note: current tools bake
   formatting into the handler callback; step 2 addresses calling the underlying
   `*.handler.ts` directly for clean data.)
2. Add `src/cli/handlers.ts` (or import directly): a name→handler map pointing at
   the `src/handlers/*.handler.ts` functions so the CLI gets raw
   `XeroClientResponse<T>` data, not MCP text blocks. This is the ~30-line map
   that decouples the CLI from MCP formatting.
3. Add `src/cli/args.ts`: `parseArgs`-based parser → `{domain, action, flags}`.
4. Add `src/cli/output.ts`: `printHuman(result)` (table/kv) and `printJson`.
5. Add `src/cli/api.ts`: the `xero api <tool-name> --args '<json>'` passthrough —
   validate `--args` against the tool's zod schema, call the handler, print.
   **Ship this first** for full coverage.
6. Add `src/cli/index.ts`: `#!/usr/bin/env node` shebang, route
   `<domain> <action>` to first-class commands, fall through to `xero api`.
   Keep under 200 lines by delegating each domain to `src/cli/domains/*.ts`.
7. First-class domains, in priority order: `invoices`, `contacts`, `reports`
   (profit-and-loss, balance-sheet, trial-balance, aged-*), then `payments`,
   `bank-transactions`, then payroll. Everything else stays on `xero api` until
   demand justifies promotion.
8. Add `xero auth` (wrap `auth-setup.ts`) and `xero auth status` (read cache,
   print tenant + expiry).
9. Wire build: new `bin` entry, `pnpm build` compiles `src/cli`, `~/bin/xero`
   shim (plain `node` exec, env sourced as the MCP server sources it).
10. Smoke test read paths against the Demo Company (`xero org`,
    `xero invoices list`, `xero api list-accounts`); confirm token refresh
    rewrites `~/.xero-tokens.json`. Guard write commands behind explicit flags.
11. Docs: a short `CLI.md` (usage, auth, `op run` setup). Do not touch the MCP
    README's fork notice.

## 5. Tool → command inventory (56 tools)

`api-name` is always available via `xero api <api-name> --args '<json>'`.
`proposed command` is the first-class ergonomic form (P1 = ship early,
P2 = promote later, P3 = escape-hatch-only).

### Invoices & related

```
┌────┬──────────────────────────┬─────────────────────────────────────┬────┐
│ #  │ api-name                 │ proposed command                    │ P  │
├────┼──────────────────────────┼─────────────────────────────────────┼────┤
│ 1  │ list-invoices            │ xero invoices list                  │ P1 │
│ 2  │ create-invoice           │ xero invoices create                │ P1 │
│ 3  │ update-invoice           │ xero invoices update                │ P1 │
│ 4  │ void-invoice             │ xero invoices void                  │ P1 │
│ 5  │ delete-draft-invoice     │ xero invoices delete-draft          │ P2 │
│ 6  │ get-invoice-history      │ xero invoices history               │ P2 │
│ 7  │ add-invoice-history      │ xero invoices add-note              │ P2 │
│ 8  │ list-repeating-invoices  │ xero invoices repeating list        │ P2 │
│ 9  │ update-repeating-invoice │ xero invoices repeating update      │ P3 │
└────┴──────────────────────────┴─────────────────────────────────────┴────┘
```

### Contacts

```
┌────┬──────────────────────────┬─────────────────────────────────────┬────┐
│ #  │ api-name                 │ proposed command                    │ P  │
├────┼──────────────────────────┼─────────────────────────────────────┼────┤
│ 10 │ list-contacts            │ xero contacts list                  │ P1 │
│ 11 │ create-contact           │ xero contacts create                │ P1 │
│ 12 │ update-contact           │ xero contacts update                │ P1 │
│ 13 │ list-contact-groups      │ xero contacts groups                │ P2 │
└────┴──────────────────────────┴─────────────────────────────────────┴────┘
```

### Credit notes, payments, bank transactions, items

```
┌────┬──────────────────────────┬─────────────────────────────────────┬────┐
│ #  │ api-name                 │ proposed command                    │ P  │
├────┼──────────────────────────┼─────────────────────────────────────┼────┤
│ 14 │ list-credit-notes        │ xero credit-notes list              │ P2 │
│ 15 │ create-credit-note       │ xero credit-notes create            │ P2 │
│ 16 │ update-credit-note       │ xero credit-notes update            │ P3 │
│ 17 │ list-payments            │ xero payments list                  │ P1 │
│ 18 │ create-payment           │ xero payments create                │ P2 │
│ 19 │ list-bank-transactions   │ xero bank-transactions list         │ P2 │
│ 20 │ create-bank-transaction  │ xero bank-transactions create       │ P2 │
│ 21 │ update-bank-transaction  │ xero bank-transactions update       │ P3 │
│ 22 │ list-items               │ xero items list                     │ P2 │
│ 23 │ create-item              │ xero items create                   │ P3 │
│ 24 │ update-item              │ xero items update                   │ P3 │
└────┴──────────────────────────┴─────────────────────────────────────┴────┘
```

### Quotes, manual journals, tracking, accounts, tax, org

```
┌────┬──────────────────────────┬─────────────────────────────────────┬────┐
│ #  │ api-name                 │ proposed command                    │ P  │
├────┼──────────────────────────┼─────────────────────────────────────┼────┤
│ 25 │ list-quotes              │ xero quotes list                    │ P2 │
│ 26 │ create-quote             │ xero quotes create                  │ P2 │
│ 27 │ update-quote             │ xero quotes update                  │ P3 │
│ 28 │ list-manual-journals     │ xero manual-journals list           │ P2 │
│ 29 │ create-manual-journal    │ xero manual-journals create         │ P3 │
│ 30 │ update-manual-journal    │ xero manual-journals update         │ P3 │
│ 31 │ list-tracking-categories │ xero tracking list                  │ P2 │
│ 32 │ create-tracking-category │ xero tracking create-category       │ P3 │
│ 33 │ update-tracking-category │ xero tracking update-category       │ P3 │
│ 34 │ create-tracking-options  │ xero tracking create-options        │ P3 │
│ 35 │ update-tracking-options  │ xero tracking update-options        │ P3 │
│ 36 │ list-accounts            │ xero accounts list                  │ P1 │
│ 37 │ list-tax-rates           │ xero tax-rates list                 │ P2 │
│ 38 │ list-organisation-details│ xero org                            │ P1 │
└────┴──────────────────────────┴─────────────────────────────────────┴────┘
```

### Reports

```
┌────┬────────────────────────────────────┬───────────────────────────────────┬────┐
│ #  │ api-name                           │ proposed command                  │ P  │
├────┼────────────────────────────────────┼───────────────────────────────────┼────┤
│ 39 │ list-profit-and-loss               │ xero reports profit-and-loss      │ P1 │
│ 40 │ list-report-balance-sheet          │ xero reports balance-sheet        │ P1 │
│ 41 │ list-trial-balance                 │ xero reports trial-balance        │ P2 │
│ 42 │ list-aged-receivables-by-contact   │ xero reports aged-receivables     │ P1 │
│ 43 │ list-aged-payables-by-contact      │ xero reports aged-payables        │ P1 │
└────┴────────────────────────────────────┴───────────────────────────────────┴────┘
```

### Payroll

```
┌────┬───────────────────────────────────────┬──────────────────────────────────────┬────┐
│ #  │ api-name                              │ proposed command                     │ P  │
├────┼───────────────────────────────────────┼──────────────────────────────────────┼────┤
│ 44 │ list-payroll-employees                │ xero payroll employees list          │ P2 │
│ 45 │ list-payroll-employee-leave           │ xero payroll leave list              │ P3 │
│ 46 │ list-payroll-employee-leave-balances  │ xero payroll leave balances          │ P3 │
│ 47 │ list-payroll-employee-leave-types     │ xero payroll leave types-for         │ P3 │
│ 48 │ list-payroll-leave-types              │ xero payroll leave types             │ P3 │
│ 49 │ list-payroll-leave-periods            │ xero payroll leave periods           │ P3 │
│ 50 │ list-timesheets                       │ xero payroll timesheets list         │ P2 │
│ 51 │ get-timesheet                         │ xero payroll timesheets get          │ P2 │
│ 52 │ create-timesheet                      │ xero payroll timesheets create       │ P3 │
│ 53 │ delete-timesheet                      │ xero payroll timesheets delete       │ P3 │
│ 54 │ approve-timesheet                     │ xero payroll timesheets approve      │ P3 │
│ 55 │ revert-timesheet                      │ xero payroll timesheets revert       │ P3 │
│ 56 │ add-timesheet-line                    │ xero payroll timesheets add-line     │ P3 │
└────┴───────────────────────────────────────┴──────────────────────────────────────┴────┘
```

Note: `update-timesheet-line` also exists (57th `.tool.ts` name
`update-timesheet-line`); the codex sweep counted 56 distinct top-level tool
files and this is the line-level twin of #56. Both are reachable via
`xero api update-timesheet-line` / `add-timesheet-line`; neither warrants a
first-class command.

## 6. Risks & open questions

1. **`xero-node` return-type coupling.** The CLI inherits the MCP tools'
   dependency on `xero-node`'s response shapes. Acceptable (same risk the MCP
   server already runs), but a `--json` passthrough is the safety valve when a
   human formatter lags an SDK change.
2. **Module-load-time auth.** `xero-client.ts` picks a strategy and throws at
   *import* if no credentials are present. A CLI that imports handlers eagerly
   will fail before parsing `--help`. Mitigation: lazy-import handlers only after
   arg parsing, so `xero --help` / `xero api --list` work without credentials.
3. **Write safety.** Several commands mutate real accounting data
   (create/void/update/delete, payment creation, timesheet approval). Per house
   billing/safety norms, gate writes behind an explicit confirmation or
   `--yes` flag and never make them the default path in scripts.
4. **Upstream drift.** Adding `src/cli/` widens the gap with upstream further.
   This is a one-way decision; document it in the README fork notice if the CLI
   ships, so future merge attempts know the CLI is fork-only.
5. **Credential availability.** The CLI relies on the same env-var credentials
   the MCP server needs; if they are absent, `xero-client.ts` throws at import
   (see risk 2). No secret-manager dependency is introduced — env + the existing
   `~/.xero-tokens.json` cache are the only auth inputs, exactly as today.
