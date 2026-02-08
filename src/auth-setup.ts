#!/usr/bin/env node

/**
 * One-time OAuth2 authorization code flow setup for Xero MCP server.
 *
 * Usage:
 *   XERO_CLIENT_ID=... XERO_CLIENT_SECRET=... npm run auth-setup
 *
 * This script:
 * 1. Starts a temporary local HTTP server on port 5174
 * 2. Opens the Xero consent URL in your browser
 * 3. Waits for the OAuth callback with the authorization code
 * 4. Exchanges the code for access + refresh tokens
 * 5. Saves tokens to ~/.xero-tokens.json
 */

import http from "http";
import fs from "fs";
import path from "path";
import os from "os";
import { URL } from "url";
import { execSync } from "child_process";
import axios from "axios";

const REDIRECT_PORT = 5174;
const REDIRECT_URI = `http://localhost:${REDIRECT_PORT}/callback`;
const TOKEN_PATH =
  process.env.XERO_TOKEN_PATH ||
  path.join(os.homedir(), ".xero-tokens.json");

const SCOPES = [
  "openid",
  "profile",
  "email",
  "offline_access",
  "accounting.transactions",
  "accounting.contacts",
  "accounting.settings",
  "accounting.reports.read",
  "payroll.settings",
  "payroll.employees",
  "payroll.timesheets",
].join(" ");

const client_id = process.env.XERO_CLIENT_ID;
const client_secret = process.env.XERO_CLIENT_SECRET;

if (!client_id || !client_secret) {
  console.error(
    "Error: XERO_CLIENT_ID and XERO_CLIENT_SECRET must be set.\n" +
      "Set them as environment variables and try again.",
  );
  process.exit(1);
}

// Generate a random state parameter for CSRF protection
const state = Math.random().toString(36).substring(2, 15);

const consentUrl =
  `https://login.xero.com/identity/connect/authorize?` +
  `response_type=code` +
  `&client_id=${encodeURIComponent(client_id)}` +
  `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
  `&scope=${encodeURIComponent(SCOPES)}` +
  `&state=${state}`;

async function exchangeCodeForTokens(code: string): Promise<{
  access_token: string;
  refresh_token: string;
  expires_in: number;
}> {
  const credentials = Buffer.from(`${client_id}:${client_secret}`).toString(
    "base64",
  );

  const response = await axios.post(
    "https://identity.xero.com/connect/token",
    `grant_type=authorization_code&code=${encodeURIComponent(code)}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}`,
    {
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
    },
  );

  return response.data;
}

async function getTenantId(accessToken: string): Promise<string> {
  const response = await axios.get("https://api.xero.com/connections", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });

  if (response.data && response.data.length > 0) {
    return response.data[0].tenantId;
  }
  throw new Error("No Xero tenants found for this account.");
}

function startCallbackServer(): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (!req.url?.startsWith("/callback")) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }

      const url = new URL(req.url, `http://localhost:${REDIRECT_PORT}`);
      const code = url.searchParams.get("code");
      const returnedState = url.searchParams.get("state");
      const error = url.searchParams.get("error");

      if (error) {
        res.writeHead(400);
        res.end(`Authorization failed: ${error}`);
        server.close();
        reject(new Error(`Xero authorization failed: ${error}`));
        return;
      }

      if (returnedState !== state) {
        res.writeHead(400);
        res.end("State mismatch — possible CSRF attack.");
        server.close();
        reject(new Error("OAuth state mismatch"));
        return;
      }

      if (!code) {
        res.writeHead(400);
        res.end("No authorization code received.");
        server.close();
        reject(new Error("No authorization code in callback"));
        return;
      }

      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(
        "<html><body><h2>Xero authorization successful!</h2>" +
          "<p>You can close this tab and return to the terminal.</p></body></html>",
      );

      server.close();
      resolve(code);
    });

    server.listen(REDIRECT_PORT, () => {
      console.log(
        `\nCallback server listening on http://localhost:${REDIRECT_PORT}/callback`,
      );
    });

    server.on("error", (err) => {
      reject(
        new Error(
          `Failed to start callback server on port ${REDIRECT_PORT}: ${err.message}`,
        ),
      );
    });
  });
}

async function main() {
  console.log("Xero OAuth2 Setup");
  console.log("=================\n");
  console.log(
    "Before continuing, ensure your Xero app has this redirect URI configured:",
  );
  console.log(`  ${REDIRECT_URI}\n`);
  console.log(
    "(Add it at developer.xero.com → Your App → Configuration → OAuth 2.0 redirect URIs)\n",
  );

  // Start the callback server first
  const codePromise = startCallbackServer();

  // Open the consent URL in the default browser
  console.log("Opening Xero authorization page in your browser...\n");
  try {
    execSync(`open "${consentUrl}"`);
  } catch {
    console.log("Could not open browser automatically. Open this URL manually:");
    console.log(`\n  ${consentUrl}\n`);
  }

  console.log("Waiting for authorization callback...\n");

  try {
    const code = await codePromise;
    console.log("Authorization code received. Exchanging for tokens...\n");

    const tokenResponse = await exchangeCodeForTokens(code);
    const tenantId = await getTenantId(tokenResponse.access_token);

    const storedTokens = {
      access_token: tokenResponse.access_token,
      refresh_token: tokenResponse.refresh_token,
      expires_at:
        Math.floor(Date.now() / 1000) + (tokenResponse.expires_in ?? 1800),
      tenant_id: tenantId,
    };

    fs.writeFileSync(TOKEN_PATH, JSON.stringify(storedTokens, null, 2), {
      mode: 0o600,
    });

    console.log(`Tokens saved to ${TOKEN_PATH}`);
    console.log(`Tenant ID: ${tenantId}`);
    console.log(
      "\nSetup complete! The MCP server will now auto-refresh tokens.",
    );
    console.log(
      "You can remove XERO_CLIENT_BEARER_TOKEN from your config if set.",
    );
  } catch (error) {
    console.error(
      "Failed:",
      error instanceof Error ? error.message : String(error),
    );
    process.exit(1);
  }
}

main();
