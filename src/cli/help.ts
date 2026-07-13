export const HELP = `xero — CLI for Xero (wraps the xero-mcp handlers)

Usage:
  xero <domain> <action> [flags]
  xero api <tool-name> --args '<json>'
  xero --mcp                      run as an MCP server (stdio)

Global flags:
  --json     print structured JSON instead of text
  --yes      confirm a write/mutating command
  --debug    print stack traces on error (or set XERO_CLI_DEBUG=1)

First-class commands (P1):
  org show
  accounts list
  invoices list [--page N] [--contact ID] [--number NUM] [--order "Date ASC"] [--status PAID,AUTHORISED]
                [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--page-size N] [--where CLAUSE]
  invoices create --contact ID --line '<json>' [--type ACCREC] [--reference R] [--date D] [--currency C] --yes
  invoices update --id ID [--line '<json>'] [--reference R] [--date D] [--due-date D] [--contact ID] --yes
  invoices void --id ID --yes
  contacts list [--page N] [--search TERM]
  contacts create --name NAME [--email E] [--phone P] --yes
  contacts update --id ID --name NAME [--email E] [--phone P] --yes
  payments list [--page N] [--number NUM] [--invoice-id ID] [--reference R] [--order O] [--where W] [--page-size N]
  reports profit-and-loss [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--periods N] [--timeframe MONTH|QUARTER|YEAR]
  reports balance-sheet [--date YYYY-MM-DD] [--periods N] [--timeframe ...]
  reports trial-balance [--date YYYY-MM-DD]
  reports aged-receivables --contact ID [--date D] [--from D] [--to D]
  reports aged-payables --contact ID [--date D] [--from D] [--to D]

Escape hatch (all 56 tools):
  xero api --list                 list every tool name
  xero api list-accounts
  xero api list-invoices --args '{"page":1}'

Auth:
  xero auth                       one-time browser consent (writes ~/.xero-tokens.json)
  xero auth status                print tenant + token expiry (no network)

Everything not promoted to a first-class command is reachable via 'xero api'.
`;
