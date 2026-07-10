import { CreateTools } from "../tools/create/index.js";
import { DeleteTools } from "../tools/delete/index.js";
import { GetTools } from "../tools/get/index.js";
import { ListTools } from "../tools/list/index.js";
import { UpdateTools } from "../tools/update/index.js";
import { ToolDefinition } from "../types/tool-definition.js";
import { ZodRawShapeCompat } from "@modelcontextprotocol/sdk/server/zod-compat.js";

export type Tool = ToolDefinition<ZodRawShapeCompat>;

// Mirrors tool-factory.ts: build a name -> tool map from the same arrays the
// MCP server registers, so the CLI has 100% tool coverage for near-zero code.
export const buildRegistry = (): Map<string, Tool> => {
  const registry = new Map<string, Tool>();
  const all = [
    ...ListTools,
    ...GetTools,
    ...CreateTools,
    ...UpdateTools,
    ...DeleteTools,
  ];
  for (const make of all) {
    const tool = make();
    registry.set(tool.name, tool);
  }
  return registry;
};

export const toolNames = (registry: Map<string, Tool>): string[] =>
  [...registry.keys()].sort();
