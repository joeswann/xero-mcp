# xero CLI

A standalone CLI that rides the same handler seam as the MCP server in this
fork. It reuses every existing tool (schema + handler), so it has 100% tool
coverage; first-class commands are ergonomics layered on top.

## Install

The CLI builds with the MCP server:

```
pnpm build      # emits dist/cli/index.js alongside dist/index.js
```

A shim at `~/bin/xero` puts it on PATH without a global install. The shim
supplies the same credentials the MCP server uses (the repo `.env` if present,
otherwise the `xero` server's env block in `~/.claude.json`) and execs
`node <repo>/dist/cli/index.js`.

## Auth

Credentials: `XERO_CLIENT_ID` / `XERO_CLIENT_SECRET` from the environment
(or `.env`), exactly as the MCP server. The refresh token lives in
`~/.xero-tokens.json` (mode 0600, override with `XERO_TOKEN_PATH`); day-to-day
commands only need the client id/secret to refresh transparently.

```
xero auth            # one-time browser consent (writes the token cache)
xero auth status     # print tenant + token expiry (no network)
```

`xero --help` works without credentials. Any command that hits the handler
layer requires credentials, because the Xero client instantiates (and throws
without creds) at module load.

## Usage

```
xero org show
xero accounts list
xero invoices list --page 1 --contact <id> --number INV-001
xero contacts list --search acme
xero payments list --page 1
xero reports profit-and-loss --from 2026-01-01 --to 2026-06-30
xero reports balance-sheet --date 2026-06-30
xero reports aged-receivables --contact <id>
```

Global flags: `--json` (structured output), `--yes` (confirm a write),
`--debug` (stack traces; or `XERO_CLI_DEBUG=1`).

### Escape hatch (all tools)

```
xero api --list
xero api list-accounts
xero api list-invoices --args '{"page":1}'
```

`xero api <tool> --args '<json>'` validates against the tool's own zod schema
and calls the handler. Write tools (`create-*`, `update-*`, `void-*`,
`delete-*`, `approve-*`, `revert-*`, `add-*`) require `--yes`.

## Deferred (P2/P3)

Reachable today via `xero api`; not yet promoted to first-class commands:
credit-notes, bank-transactions, items, quotes, manual-journals, tracking,
tax-rates, contact-groups, repeating invoices, invoice history/notes,
delete-draft-invoice, payments create, and all payroll (employees, leave,
timesheets).
