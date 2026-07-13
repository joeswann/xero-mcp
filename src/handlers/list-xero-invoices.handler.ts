import { xeroClient } from "../clients/xero-client.js";
import { XeroClientResponse } from "../types/tool-response.js";
import { formatError } from "../helpers/format-error.js";
import { Invoice } from "xero-node";
import { getClientHeaders } from "../helpers/get-client-headers.js";

export type ListInvoicesOptions = {
  where?: string;
  order?: string;
  pageSize?: number;
  statuses?: string[];
  fromDate?: string;
  toDate?: string;
};

// Xero where syntax wants DateTime(y,m,d)
const dateTime = (d: string): string => {
  const [y, m, day] = d.split("-").map(Number);
  return `DateTime(${y},${m},${day})`;
};

const buildWhere = (opts: ListInvoicesOptions): string | undefined => {
  const conditions: string[] = [];
  if (opts.where) conditions.push(opts.where);
  if (opts.fromDate) conditions.push(`Date >= ${dateTime(opts.fromDate)}`);
  if (opts.toDate) conditions.push(`Date <= ${dateTime(opts.toDate)}`);
  return conditions.length ? conditions.join(" AND ") : undefined;
};

async function getInvoices(
  invoiceNumbers: string[] | undefined,
  contactIds: string[] | undefined,
  page: number,
  opts: ListInvoicesOptions = {},
): Promise<Invoice[]> {
  await xeroClient.authenticate();

  const invoices = await xeroClient.accountingApi.getInvoices(
    xeroClient.tenantId,
    undefined, // ifModifiedSince
    buildWhere(opts),
    opts.order ?? "UpdatedDateUTC DESC",
    undefined, // iDs
    invoiceNumbers, // invoiceNumbers
    contactIds, // contactIDs
    opts.statuses,
    page,
    false, // includeArchived
    false, // createdByMyApp
    undefined, // unitdp
    false, // summaryOnly
    opts.pageSize ?? 10,
    undefined, // searchTerm
    getClientHeaders(),
  );
  return invoices.body.invoices ?? [];
}

export async function getOnlineInvoiceUrl(
  invoiceId: string,
): Promise<string | undefined> {
  await xeroClient.authenticate();

  const response = await xeroClient.accountingApi.getOnlineInvoice(
    xeroClient.tenantId,
    invoiceId,
    getClientHeaders(),
  );
  return response.body.onlineInvoices?.[0]?.onlineInvoiceUrl;
}

/**
 * List all invoices from Xero
 */
export async function listXeroInvoices(
  page: number = 1,
  contactIds?: string[],
  invoiceNumbers?: string[],
  opts: ListInvoicesOptions = {},
): Promise<XeroClientResponse<Invoice[]>> {
  try {
    const invoices = await getInvoices(invoiceNumbers, contactIds, page, opts);

    return {
      result: invoices,
      isError: false,
      error: null,
    };
  } catch (error) {
    return {
      result: null,
      isError: true,
      error: formatError(error),
    };
  }
}
