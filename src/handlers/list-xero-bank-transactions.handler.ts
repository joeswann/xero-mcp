import { xeroClient } from "../clients/xero-client.js";
import { BankTransaction } from "xero-node";
import { getClientHeaders } from "../helpers/get-client-headers.js";
import { XeroClientResponse } from "../types/tool-response.js";
import { formatError } from "../helpers/format-error.js";

export type ListBankTransactionsOptions = {
  where?: string;
  order?: string;
  pageSize?: number;
};

async function getBankTransactions(
  page: number,
  bankAccountId?: string,
  opts: ListBankTransactionsOptions = {},
): Promise<BankTransaction[]> {
  await xeroClient.authenticate();

  const conditions: string[] = [];
  if (bankAccountId) conditions.push(`BankAccount.AccountID=guid("${bankAccountId}")`);
  if (opts.where) conditions.push(opts.where);

  const response = await xeroClient.accountingApi.getBankTransactions(xeroClient.tenantId,
      undefined, // ifModifiedSince
      conditions.length ? conditions.join(" AND ") : undefined,
      opts.order ?? "Date DESC",
      page, // page
      undefined, // unitdp
      opts.pageSize ?? 10,
      getClientHeaders()
  );

  return response.body.bankTransactions ?? [];
}

export async function listXeroBankTransactions(
  page: number = 1,
  bankAccountId?: string,
  opts: ListBankTransactionsOptions = {}
): Promise<XeroClientResponse<BankTransaction[]>> {
  try {
    const bankTransactions = await getBankTransactions(page, bankAccountId, opts);

    return {
      result: bankTransactions,
      isError: false,
      error: null
    }
  } catch (error) {
    return {
      result: null,
      isError: true,
      error: formatError(error)
    }
  }
}