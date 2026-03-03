import { xeroClient } from "../clients/xero-client.js";
import { XeroClientResponse } from "../types/tool-response.js";
import { formatError } from "../helpers/format-error.js";
import { Invoice } from "xero-node";
import { getClientHeaders } from "../helpers/get-client-headers.js";

async function deleteDraftInvoice(
  invoiceId: string,
): Promise<Invoice | undefined> {
  await xeroClient.authenticate();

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

  if (existingInvoice.status !== Invoice.StatusEnum.DRAFT) {
    throw new Error(
      `Cannot delete invoice with status "${existingInvoice.status}". Only DRAFT invoices can be deleted.`,
    );
  }

  const response = await xeroClient.accountingApi.updateInvoice(
    xeroClient.tenantId,
    invoiceId,
    {
      invoices: [
        {
          invoiceID: invoiceId,
          status: Invoice.StatusEnum.DELETED,
        },
      ],
    },
    undefined,
    undefined,
    getClientHeaders(),
  );

  return response.body.invoices?.[0];
}

export async function deleteXeroDraftInvoice(
  invoiceId: string,
): Promise<XeroClientResponse<Invoice>> {
  try {
    const deletedInvoice = await deleteDraftInvoice(invoiceId);

    if (!deletedInvoice) {
      throw new Error("Invoice delete operation failed.");
    }

    return {
      result: deletedInvoice,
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
