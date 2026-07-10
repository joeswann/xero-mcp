import { xeroClient } from "../clients/xero-client.js";
import { XeroClientResponse } from "../types/tool-response.js";
import { formatError } from "../helpers/format-error.js";
import { HistoryRecord } from "xero-node";
import { getClientHeaders } from "../helpers/get-client-headers.js";

export async function getXeroInvoiceHistory(
  invoiceId: string,
): Promise<XeroClientResponse<HistoryRecord[]>> {
  try {
    await xeroClient.authenticate();

    const response = await xeroClient.accountingApi.getInvoiceHistory(
      xeroClient.tenantId,
      invoiceId,
      getClientHeaders(),
    );

    const records = response.body.historyRecords ?? [];

    return {
      result: records,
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
