import { xeroClient } from "../clients/xero-client.js";
import { XeroClientResponse } from "../types/tool-response.js";
import { formatError } from "../helpers/format-error.js";
import { HistoryRecord } from "xero-node";
import { getClientHeaders } from "../helpers/get-client-headers.js";

export async function addXeroInvoiceHistory(
  invoiceId: string,
  details: string,
): Promise<XeroClientResponse<HistoryRecord>> {
  try {
    await xeroClient.authenticate();

    const response = await xeroClient.accountingApi.createInvoiceHistory(
      xeroClient.tenantId,
      invoiceId,
      {
        historyRecords: [{ details }],
      },
      undefined,
      getClientHeaders(),
    );

    const record = response.body.historyRecords?.[0];

    if (!record) {
      throw new Error("Failed to add history note to invoice.");
    }

    return {
      result: record,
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
