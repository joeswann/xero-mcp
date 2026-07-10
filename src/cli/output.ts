// The reused MCP tool handlers return { content: [{ type, text }] }. The CLI
// renders those text blocks for humans, or emits structured JSON on --json.
type TextBlock = { type: string; text?: string };
type ToolResult = { content?: TextBlock[]; isError?: boolean };

const textOf = (result: ToolResult): string =>
  (result.content ?? [])
    .map((b) => (typeof b.text === "string" ? b.text : JSON.stringify(b)))
    .join("\n");

const isErrorResult = (result: ToolResult): boolean => {
  if (result.isError) return true;
  // Tool handlers signal errors by prefixing the first block with "Error".
  const first = result.content?.[0]?.text ?? "";
  return /^Error(:| )/i.test(first);
};

export const printResult = (result: ToolResult, json: boolean): void => {
  const err = isErrorResult(result);
  const out = json
    ? JSON.stringify(result.content ?? result, null, 2)
    : textOf(result);
  if (err) {
    process.stderr.write(out + "\n");
    process.exitCode = 1;
  } else {
    process.stdout.write(out + "\n");
  }
};

export const fail = (message: string, debug?: unknown): never => {
  process.stderr.write(`Error: ${message}\n`);
  if (debug && process.env.XERO_CLI_DEBUG) {
    process.stderr.write(String((debug as Error)?.stack ?? debug) + "\n");
  }
  process.exit(1);
};
