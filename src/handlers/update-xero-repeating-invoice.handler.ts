import { xeroClient } from "../clients/xero-client.js";
import { XeroClientResponse } from "../types/tool-response.js";
import { formatError } from "../helpers/format-error.js";
import { RepeatingInvoice } from "xero-node";
import { getClientHeaders } from "../helpers/get-client-headers.js";

async function updateRepeatingInvoice(
  repeatingInvoiceId: string,
  status: RepeatingInvoice.StatusEnum,
): Promise<RepeatingInvoice | undefined> {
  await xeroClient.authenticate();

  const response = await xeroClient.accountingApi.updateRepeatingInvoice(
    xeroClient.tenantId,
    repeatingInvoiceId,
    {
      repeatingInvoices: [
        {
          repeatingInvoiceID: repeatingInvoiceId,
          status: status,
        },
      ],
    },
    undefined, // idempotencyKey
    getClientHeaders(),
  );

  return response.body.repeatingInvoices?.[0];
}

/**
 * Update a repeating invoice in Xero (e.g. to delete/disable it)
 */
export async function updateXeroRepeatingInvoice(
  repeatingInvoiceId: string,
  status: RepeatingInvoice.StatusEnum,
): Promise<XeroClientResponse<RepeatingInvoice>> {
  try {
    const updatedInvoice = await updateRepeatingInvoice(
      repeatingInvoiceId,
      status,
    );

    if (!updatedInvoice) {
      throw new Error("Repeating invoice update failed.");
    }

    return {
      result: updatedInvoice,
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
