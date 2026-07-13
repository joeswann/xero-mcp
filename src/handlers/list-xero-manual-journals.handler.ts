import { ManualJournal } from "xero-node";
import { xeroClient } from "../clients/xero-client.js";
import { formatError } from "../helpers/format-error.js";
import { XeroClientResponse } from "../types/tool-response.js";
import { getClientHeaders } from "../helpers/get-client-headers.js";

export type ListManualJournalsOptions = {
  where?: string;
  order?: string;
  pageSize?: number;
};

async function getManualJournals(
  page: number,
  manualJournalId?: string,
  modifiedAfter?: string,
  opts: ListManualJournalsOptions = {},
): Promise<ManualJournal[]> {
  await xeroClient.authenticate();

  if (manualJournalId) {
    const response = await xeroClient.accountingApi.getManualJournal(
      xeroClient.tenantId,
      manualJournalId,
      getClientHeaders(),
    );

    return response.body.manualJournals ?? [];
  }

  const response = await xeroClient.accountingApi.getManualJournals(
    xeroClient.tenantId,
    modifiedAfter ? new Date(modifiedAfter) : undefined,
    opts.where,
    opts.order ?? "UpdatedDateUTC DESC",
    page,
    opts.pageSize ?? 10,
    getClientHeaders(),
  );

  return response.body.manualJournals ?? [];
}

/**
 * List all manual journals from Xero.
 */
export async function listXeroManualJournals(
  page: number = 1,
  manualJournalId?: string,
  modifiedAfter?: string,
  opts: ListManualJournalsOptions = {},
): Promise<XeroClientResponse<ManualJournal[]>> {
  try {
    const manualJournals = await getManualJournals(
      page,
      manualJournalId,
      modifiedAfter,
      opts,
    );

    return {
      result: manualJournals,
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
