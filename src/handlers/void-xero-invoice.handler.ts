import { xeroClient } from "../clients/xero-client.js";
import { XeroClientResponse } from "../types/tool-response.js";
import { formatError } from "../helpers/format-error.js";
import { Invoice } from "xero-node";
import { getClientHeaders } from "../helpers/get-client-headers.js";

async function voidInvoice(invoiceId: string): Promise<Invoice | undefined> {
  await xeroClient.authenticate();

  // Verify invoice exists and is in a voidable state
  const getResponse = await xeroClient.accountingApi.getInvoice(
    xeroClient.tenantId,
    invoiceId,
    undefined,
    getClientHeaders(),
  );

  const existingInvoice = getResponse.body.invoices?.[0];
  if (!existingInvoice) {
    throw new Error(`Invoice ${invoiceId} not found`);
  }

  const status = existingInvoice.status;
  if (
    status !== Invoice.StatusEnum.AUTHORISED &&
    status !== Invoice.StatusEnum.SUBMITTED &&
    status !== Invoice.StatusEnum.DRAFT
  ) {
    throw new Error(
      `Cannot void invoice with status "${status}". Only DRAFT, SUBMITTED, or AUTHORISED invoices can be voided.`,
    );
  }

  const response = await xeroClient.accountingApi.updateInvoice(
    xeroClient.tenantId,
    invoiceId,
    {
      invoices: [
        {
          invoiceID: invoiceId,
          status: Invoice.StatusEnum.VOIDED,
        },
      ],
    },
    undefined,
    undefined,
    getClientHeaders(),
  );

  return response.body.invoices?.[0];
}

/**
 * Void an existing invoice in Xero
 */
export async function voidXeroInvoice(
  invoiceId: string,
): Promise<XeroClientResponse<Invoice>> {
  try {
    const voidedInvoice = await voidInvoice(invoiceId);

    if (!voidedInvoice) {
      throw new Error("Invoice void operation failed.");
    }

    return {
      result: voidedInvoice,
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
