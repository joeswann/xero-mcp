import { xeroClient } from "../clients/xero-client.js";
import { XeroClientResponse } from "../types/tool-response.js";
import { formatError } from "../helpers/format-error.js";
import { CreditNote } from "xero-node";
import { getClientHeaders } from "../helpers/get-client-headers.js";

export type ListCreditNotesOptions = {
  where?: string;
  order?: string;
  pageSize?: number;
};

async function getCreditNotes(
  contactId: string | undefined,
  page: number,
  opts: ListCreditNotesOptions = {},
): Promise<CreditNote[]> {
  await xeroClient.authenticate();

  const conditions: string[] = [];
  if (contactId) conditions.push(`Contact.ContactID=guid("${contactId}")`);
  if (opts.where) conditions.push(opts.where);

  const response = await xeroClient.accountingApi.getCreditNotes(
    xeroClient.tenantId,
    undefined, // ifModifiedSince
    conditions.length ? conditions.join(" AND ") : undefined,
    opts.order ?? "UpdatedDateUTC DESC",
    page, // page
    undefined, // unitdp
    opts.pageSize ?? 10,
    getClientHeaders(),
  );

  return response.body.creditNotes ?? [];
}

/**
 * List all credit notes from Xero
 */
export async function listXeroCreditNotes(
  page: number = 1,
  contactId?: string,
  opts: ListCreditNotesOptions = {},
): Promise<XeroClientResponse<CreditNote[]>> {
  try {
    const creditNotes = await getCreditNotes(contactId, page, opts);

    return {
      result: creditNotes,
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
