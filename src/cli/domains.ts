import type { Parsed } from "./args.js";
import { coerce } from "./args.js";
import { fail, printResult } from "./output.js";

type Kind = "number" | "boolean" | "array" | "string" | "json";
type Flag = { field: string; kind: Kind; required?: boolean; default?: unknown };
type Cmd = { tool: string; write?: boolean; flags: Record<string, Flag> };

// domain -> action -> command. Flags map CLI --names to tool schema fields.
const COMMANDS: Record<string, Record<string, Cmd>> = {
  org: {
    show: { tool: "list-organisation-details", flags: {} },
  },
  accounts: {
    list: { tool: "list-accounts", flags: {} },
  },
  invoices: {
    list: {
      tool: "list-invoices",
      flags: {
        page: { field: "page", kind: "number", default: 1 },
        contact: { field: "contactIds", kind: "array" },
        number: { field: "invoiceNumbers", kind: "array" },
        order: { field: "order", kind: "string" },
        where: { field: "where", kind: "string" },
        "page-size": { field: "pageSize", kind: "number" },
        status: { field: "statuses", kind: "array" },
        from: { field: "fromDate", kind: "string" },
        to: { field: "toDate", kind: "string" },
      },
    },
    create: {
      tool: "create-invoice",
      write: true,
      flags: {
        contact: { field: "contactId", kind: "string", required: true },
        line: { field: "lineItems", kind: "json", required: true },
        type: { field: "type", kind: "string" },
        reference: { field: "reference", kind: "string" },
        date: { field: "date", kind: "string" },
        currency: { field: "currencyCode", kind: "string" },
      },
    },
    update: {
      tool: "update-invoice",
      write: true,
      flags: {
        id: { field: "invoiceId", kind: "string", required: true },
        line: { field: "lineItems", kind: "json" },
        reference: { field: "reference", kind: "string" },
        "due-date": { field: "dueDate", kind: "string" },
        date: { field: "date", kind: "string" },
        contact: { field: "contactId", kind: "string" },
      },
    },
    void: {
      tool: "void-invoice",
      write: true,
      flags: { id: { field: "invoiceId", kind: "string", required: true } },
    },
  },
  contacts: {
    list: {
      tool: "list-contacts",
      flags: {
        page: { field: "page", kind: "number" },
        search: { field: "searchTerm", kind: "string" },
      },
    },
    create: {
      tool: "create-contact",
      write: true,
      flags: {
        name: { field: "name", kind: "string", required: true },
        email: { field: "email", kind: "string" },
        phone: { field: "phone", kind: "string" },
      },
    },
    update: {
      tool: "update-contact",
      write: true,
      flags: {
        id: { field: "contactId", kind: "string", required: true },
        name: { field: "name", kind: "string", required: true },
        email: { field: "email", kind: "string" },
        phone: { field: "phone", kind: "string" },
      },
    },
  },
  payments: {
    list: {
      tool: "list-payments",
      flags: {
        page: { field: "page", kind: "number", default: 1 },
        number: { field: "invoiceNumber", kind: "string" },
        "invoice-id": { field: "invoiceId", kind: "string" },
        reference: { field: "reference", kind: "string" },
        order: { field: "order", kind: "string" },
        where: { field: "where", kind: "string" },
        "page-size": { field: "pageSize", kind: "number" },
      },
    },
  },
  reports: {
    "profit-and-loss": {
      tool: "list-profit-and-loss",
      flags: {
        from: { field: "fromDate", kind: "string" },
        to: { field: "toDate", kind: "string" },
        periods: { field: "periods", kind: "number" },
        timeframe: { field: "timeframe", kind: "string" },
      },
    },
    "balance-sheet": {
      tool: "list-report-balance-sheet",
      flags: {
        date: { field: "date", kind: "string" },
        periods: { field: "periods", kind: "number" },
        timeframe: { field: "timeframe", kind: "string" },
      },
    },
    "trial-balance": {
      tool: "list-trial-balance",
      flags: { date: { field: "date", kind: "string" } },
    },
    "aged-receivables": {
      tool: "list-aged-receivables-by-contact",
      flags: {
        contact: { field: "contactId", kind: "string", required: true },
        date: { field: "reportDate", kind: "string" },
        from: { field: "invoicesFromDate", kind: "string" },
        to: { field: "invoicesToDate", kind: "string" },
      },
    },
    "aged-payables": {
      tool: "list-aged-payables-by-contact",
      flags: {
        contact: { field: "contactId", kind: "string", required: true },
        date: { field: "reportDate", kind: "string" },
        from: { field: "invoicesFromDate", kind: "string" },
        to: { field: "invoicesToDate", kind: "string" },
      },
    },
  },
};

const buildArgs = (cmd: Cmd, flags: Parsed["flags"]): Record<string, unknown> => {
  const args: Record<string, unknown> = {};
  for (const [name, spec] of Object.entries(cmd.flags)) {
    const raw = flags[name];
    if (raw === undefined) {
      if (spec.default !== undefined) args[spec.field] = spec.default;
      else if (spec.required) fail(`--${name} is required`);
      continue;
    }
    try {
      args[spec.field] = coerce(raw, spec.kind);
    } catch (e) {
      fail(`--${name}: ${(e as Error).message}`, e);
    }
  }
  return args;
};

const usage = (domain: string, action: string, cmd: Cmd): string => {
  const flags = Object.entries(cmd.flags)
    .map(([name, f]) => {
      const part = f.kind === "boolean" ? `--${name}` : `--${name} <${f.kind}>`;
      return f.required ? part : `[${part}]`;
    })
    .join(" ");
  return `Usage: xero ${domain} ${action}${flags ? ` ${flags}` : ""}${cmd.write ? " --yes" : ""}\n`;
};

export const runDomain = async (
  domain: string,
  action: string | undefined,
  p: Parsed,
): Promise<boolean> => {
  const actions = COMMANDS[domain];
  if (!actions) return false;
  const cmd = action ? actions[action] : undefined;
  if (!cmd) {
    if (p.flags.help) {
      process.stdout.write(`Actions for ${domain}: ${Object.keys(actions).join(", ")}\n`);
      return true;
    }
    fail(`unknown action "${action ?? ""}" for ${domain}. One of: ${Object.keys(actions).join(", ")}`);
    return true;
  }
  if (p.flags.help) {
    process.stdout.write(usage(domain, action!, cmd));
    return true;
  }
  if (cmd.write && !p.yes) {
    fail(`"${domain} ${action}" mutates live data. Re-run with --yes to confirm.`);
  }
  const args = buildArgs(cmd, p.flags);

  const { buildRegistry } = await import("./registry.js");
  const tool = buildRegistry().get(cmd.tool);
  if (!tool) fail(`internal: tool ${cmd.tool} not found`);

  const { invokeTool } = await import("./invoke.js");
  try {
    const result = await invokeTool(tool!, args);
    printResult(result as never, p.json);
  } catch (e) {
    fail((e as Error).message, e);
  }
  return true;
};
