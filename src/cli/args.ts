export type Parsed = {
  positionals: string[];
  flags: Record<string, string | boolean | (string | boolean)[]>;
  json: boolean;
  debug: boolean;
  yes: boolean;
};

const BOOLS = new Set(["json", "debug", "yes", "help"]);

const setFlag = (
  flags: Parsed["flags"],
  key: string,
  value: string | boolean,
): void => {
  const existing = flags[key];
  if (existing === undefined) flags[key] = value;
  else if (Array.isArray(existing)) existing.push(value);
  else flags[key] = [existing, value];
};

// Hand-rolled parser: node's parseArgs coerces unknown flags to booleans and
// pushes their values to positionals, which loses --flag values. Here a
// --flag takes the next non-flag token as its value; boolean flags and
// terminal flags become true. Supports --flag=value and repeated flags.
export const parse = (argv: string[]): Parsed => {
  const positionals: string[] = [];
  const flags: Parsed["flags"] = {};

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      positionals.push(arg);
      continue;
    }
    const body = arg.slice(2);
    const eq = body.indexOf("=");
    if (eq !== -1) {
      setFlag(flags, body.slice(0, eq), body.slice(eq + 1));
      continue;
    }
    if (BOOLS.has(body)) {
      setFlag(flags, body, true);
      continue;
    }
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      setFlag(flags, body, next);
      i++;
    } else {
      setFlag(flags, body, true);
    }
  }

  const json = flags.json === true;
  const debug = flags.debug === true;
  const yes = flags.yes === true;
  delete flags.json;
  delete flags.debug;
  delete flags.yes;
  return { positionals, flags, json, debug, yes };
};

const asString = (v: unknown): string =>
  Array.isArray(v) ? String(v[v.length - 1]) : String(v);

// Coerce a raw flag value to the type a zod field expects. Field kinds are the
// small set the tool schemas actually use: number, boolean, array, enum, string.
export const coerce = (
  raw: unknown,
  kind: "number" | "boolean" | "array" | "string" | "json",
): unknown => {
  switch (kind) {
    case "number":
      return Number(asString(raw));
    case "boolean":
      return raw === true || asString(raw) === "true";
    case "array":
      return Array.isArray(raw)
        ? raw.map(String)
        : asString(raw)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
    case "json":
      return JSON.parse(asString(raw));
    default:
      return asString(raw);
  }
};
