import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { Parsed } from "./args.js";
import { fail } from "./output.js";

const tokenPath = (): string =>
  process.env.XERO_TOKEN_PATH || path.join(os.homedir(), ".xero-tokens.json");

const status = (json: boolean): void => {
  let raw: string;
  try {
    raw = fs.readFileSync(tokenPath(), "utf-8");
  } catch {
    fail(`no token cache at ${tokenPath()}. Run: xero auth`);
    return;
  }
  const t = JSON.parse(raw) as { expires_at?: number; tenant_id?: string };
  const expiresAt = t.expires_at ?? 0;
  const secs = expiresAt - Math.floor(Date.now() / 1000);
  const info = {
    tenant_id: t.tenant_id ?? "unknown",
    expires_at: new Date(expiresAt * 1000).toISOString(),
    expired: secs <= 0,
    seconds_until_expiry: secs,
  };
  if (json) {
    process.stdout.write(JSON.stringify(info, null, 2) + "\n");
    return;
  }
  process.stdout.write(
    `Tenant:  ${info.tenant_id}\n` +
      `Expires: ${info.expires_at} (${info.expired ? "EXPIRED" : `${secs}s left`})\n`,
  );
};

// xero auth        -> run the one-time browser consent flow (auth-setup)
// xero auth status -> read cache, print tenant + expiry (no network)
export const runAuth = async (p: Parsed): Promise<void> => {
  if (p.positionals[0] === "status") return status(p.json);
  const here = path.dirname(fileURLToPath(import.meta.url));
  const setup = path.resolve(here, "..", "auth-setup.js");
  const r = spawnSync(process.execPath, [setup], { stdio: "inherit" });
  if (r.status !== 0) fail("auth-setup failed");
};
