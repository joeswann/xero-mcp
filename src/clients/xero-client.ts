import axios, { AxiosError } from "axios";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import os from "os";
import {
  IXeroClientConfig,
  Organisation,
  TokenSet,
  XeroClient,
} from "xero-node";

import { ensureError } from "../helpers/ensure-error.js";

dotenv.config();

const client_id = process.env.XERO_CLIENT_ID;
const client_secret = process.env.XERO_CLIENT_SECRET;
const bearer_token = process.env.XERO_CLIENT_BEARER_TOKEN;
const grant_type = "client_credentials";
const token_path =
  process.env.XERO_TOKEN_PATH ||
  path.join(os.homedir(), ".xero-tokens.json");

interface StoredTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  tenant_id: string;
}

function loadStoredTokens(): StoredTokens | null {
  try {
    const data = fs.readFileSync(token_path, "utf-8");
    return JSON.parse(data) as StoredTokens;
  } catch {
    return null;
  }
}

function saveStoredTokens(tokens: StoredTokens): void {
  fs.writeFileSync(token_path, JSON.stringify(tokens, null, 2), {
    mode: 0o600,
  });
}

const storedTokens = loadStoredTokens();

if (!bearer_token && (!client_id || !client_secret) && !storedTokens) {
  throw Error("Environment Variables not set - please check your .env file");
}

abstract class MCPXeroClient extends XeroClient {
  public tenantId: string;
  private shortCode: string;

  protected constructor(config?: IXeroClientConfig) {
    super(config);
    this.tenantId = "";
    this.shortCode = "";
  }

  public abstract authenticate(): Promise<void>;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  override async updateTenants(fullOrgDetails?: boolean): Promise<any[]> {
    await super.updateTenants(fullOrgDetails);
    if (this.tenants && this.tenants.length > 0) {
      this.tenantId = this.tenants[0].tenantId;
    }
    return this.tenants;
  }

  private async getOrganisation(): Promise<Organisation> {
    await this.authenticate();

    const organisationResponse = await this.accountingApi.getOrganisations(
      this.tenantId || "",
    );

    const organisation = organisationResponse.body.organisations?.[0];

    if (!organisation) {
      throw new Error("Failed to retrieve organisation");
    }

    return organisation;
  }

  public async getShortCode(): Promise<string | undefined> {
    if (!this.shortCode) {
      try {
        const organisation = await this.getOrganisation();
        this.shortCode = organisation.shortCode ?? "";
      } catch (error: unknown) {
        const err = ensureError(error);

        throw new Error(
          `Failed to get Organisation short code: ${err.message}`,
        );
      }
    }
    return this.shortCode;
  }
}

class CustomConnectionsXeroClient extends MCPXeroClient {
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(config: {
    clientId: string;
    clientSecret: string;
    grantType: string;
  }) {
    super(config);
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
  }

  public async getClientCredentialsToken(): Promise<TokenSet> {
    const scope =
      "accounting.transactions accounting.contacts accounting.settings accounting.reports.read payroll.settings payroll.employees payroll.timesheets";
    const credentials = Buffer.from(
      `${this.clientId}:${this.clientSecret}`,
    ).toString("base64");

    try {
      const response = await axios.post(
        "https://identity.xero.com/connect/token",
        `grant_type=client_credentials&scope=${encodeURIComponent(scope)}`,
        {
          headers: {
            Authorization: `Basic ${credentials}`,
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
        },
      );

      // Get the tenant ID from the connections endpoint
      const token = response.data.access_token;
      const connectionsResponse = await axios.get(
        "https://api.xero.com/connections",
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        },
      );

      if (connectionsResponse.data && connectionsResponse.data.length > 0) {
        this.tenantId = connectionsResponse.data[0].tenantId;
      }

      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError;
      throw new Error(
        `Failed to get Xero token: ${axiosError.response?.data || axiosError.message}`,
      );
    }
  }

  public async authenticate() {
    const tokenResponse = await this.getClientCredentialsToken();

    this.setTokenSet({
      access_token: tokenResponse.access_token,
      expires_in: tokenResponse.expires_in,
      token_type: tokenResponse.token_type,
    });
  }
}

class BearerTokenXeroClient extends MCPXeroClient {
  private readonly bearerToken: string;

  constructor(config: { bearerToken: string }) {
    super();
    this.bearerToken = config.bearerToken;
  }

  async authenticate(): Promise<void> {
    this.setTokenSet({
      access_token: this.bearerToken,
    });

    await this.updateTenants();
  }
}

class AuthCodeXeroClient extends MCPXeroClient {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private cachedExpiresAt: number;

  constructor(config: {
    clientId: string;
    clientSecret: string;
    storedTokens: StoredTokens;
  }) {
    super({ clientId: config.clientId, clientSecret: config.clientSecret });
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
    this.cachedExpiresAt = config.storedTokens.expires_at;
    this.tenantId = config.storedTokens.tenant_id;
  }

  async authenticate(): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    const tokens = loadStoredTokens();

    if (!tokens?.refresh_token) {
      throw new Error(
        "No refresh token found. Run `npm run auth-setup` to authenticate.",
      );
    }

    // If access token is still valid (with 60s buffer), just set it
    if (tokens.access_token && tokens.expires_at > now + 60) {
      this.setTokenSet({ access_token: tokens.access_token });
      this.cachedExpiresAt = tokens.expires_at;
      if (!this.tenantId) {
        this.tenantId = tokens.tenant_id;
        await this.updateTenants();
      }
      return;
    }

    // Otherwise refresh
    const newTokenSet = await this.refreshWithRefreshToken(
      this.clientId,
      this.clientSecret,
      tokens.refresh_token,
    );

    const expiresAt = now + (newTokenSet.expires_in ?? 1800);

    // Fetch tenant if we don't have one yet
    if (!this.tenantId) {
      await this.updateTenants();
    }

    saveStoredTokens({
      access_token: newTokenSet.access_token ?? "",
      refresh_token: newTokenSet.refresh_token ?? tokens.refresh_token,
      expires_at: expiresAt,
      tenant_id: this.tenantId,
    });

    this.cachedExpiresAt = expiresAt;
  }
}

function createXeroClient(): MCPXeroClient {
  // Priority 1: OAuth2 auth code flow with stored refresh token
  if (client_id && client_secret && storedTokens?.refresh_token) {
    return new AuthCodeXeroClient({
      clientId: client_id,
      clientSecret: client_secret,
      storedTokens,
    });
  }

  // Priority 2: Static bearer token
  if (bearer_token) {
    return new BearerTokenXeroClient({ bearerToken: bearer_token });
  }

  // Priority 3: Client credentials (Custom Connection subscription)
  if (client_id && client_secret) {
    return new CustomConnectionsXeroClient({
      clientId: client_id,
      clientSecret: client_secret,
      grantType: grant_type,
    });
  }

  throw new Error("Environment Variables not set - please check your .env file");
}

export const xeroClient = createXeroClient();
