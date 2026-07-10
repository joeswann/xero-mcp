import type { Parsed } from "./args.js";
import { fail, printResult } from "./output.js";

const WRITE = /^(create|update|void|delete|approve|revert|add)-/;

// xero api <tool-name> --args '<json>'  (full 56-tool escape hatch)
export const runApi = async (p: Parsed): Promise<void> => {
  const { buildRegistry, toolNames } = await import("./registry.js");
  const registry = buildRegistry();

  const name = p.positionals[0];
  if (!name || name === "--list") {
    process.stdout.write(toolNames(registry).join("\n") + "\n");
    return;
  }

  const tool = registry.get(name);
  if (!tool) fail(`unknown tool "${name}". Run: xero api --list`);

  if (WRITE.test(name) && !p.yes) {
    fail(`"${name}" mutates live data. Re-run with --yes to confirm.`);
  }

  let args: Record<string, unknown> = {};
  const rawArgs = p.flags.args;
  if (rawArgs !== undefined) {
    try {
      args = JSON.parse(String(rawArgs));
    } catch (e) {
      fail("--args must be valid JSON", e);
    }
  }

  const { invokeTool } = await import("./invoke.js");
  try {
    const result = await invokeTool(tool!, args);
    printResult(result as never, p.json);
  } catch (e) {
    fail((e as Error).message, e);
  }
};
