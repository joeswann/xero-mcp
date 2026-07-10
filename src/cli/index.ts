#!/usr/bin/env node
import { parse } from "./args.js";
import { HELP } from "./help.js";
import { fail } from "./output.js";

const main = async (): Promise<void> => {
  const argv = process.argv.slice(2);

  // --mcp: hand off to the stdio MCP server (nothing else on stdout).
  if (argv[0] === "--mcp") {
    await import("../index.js");
    return;
  }

  if (argv.length === 0 || argv[0] === "--help" || argv[0] === "-h") {
    process.stdout.write(HELP);
    return;
  }

  const p = parse(argv);
  const [domain, action] = p.positionals;

  if (p.debug) process.env.XERO_CLI_DEBUG = "1";

  if (domain === "api") {
    p.positionals = p.positionals.slice(1);
    const { runApi } = await import("./api.js");
    await runApi(p);
    return;
  }

  if (domain === "auth") {
    p.positionals = p.positionals.slice(1);
    const { runAuth } = await import("./auth.js");
    await runAuth(p);
    return;
  }

  const { runDomain } = await import("./domains.js");
  const handled = await runDomain(domain, action, p);
  if (!handled) {
    fail(`unknown command "${domain}". Run: xero --help`);
  }
};

main().catch((e) => fail((e as Error).message, e));
