import { z } from "zod";
import type { Tool } from "./registry.js";

// Validate an args object against the tool's own zod shape, then call the
// existing MCP handler. Reusing the handler means the CLI inherits auth,
// pagination, and formatting the MCP server already ships.
export const invokeTool = async (
  tool: Tool,
  args: Record<string, unknown>,
) => {
  const shape = tool.schema as Record<string, z.ZodTypeAny> | undefined;
  const parsed = shape ? z.object(shape).parse(args) : args;
  // ToolCallback signature is (args, extra); the Xero handlers ignore extra.
  const handler = tool.handler as (
    a: unknown,
    extra: unknown,
  ) => Promise<unknown>;
  return handler(parsed, {});
};
