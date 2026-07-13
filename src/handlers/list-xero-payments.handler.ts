import { xeroClient } from "../clients/xero-client.js";
import { XeroClientResponse } from "../types/tool-response.js";
import { formatError } from "../helpers/format-error.js";
import { Payment } from "xero-node";
import { getClientHeaders } from "../helpers/get-client-headers.js";

export type ListPaymentsFilters = {
  invoiceNumber?: string;
  invoiceId?: string;
  paymentId?: string;
  reference?: string;
  where?: string;
  order?: string;
  pageSize?: number;
};

async function getPayments(
  page: number = 1,
  {
    invoiceNumber,
    invoiceId,
    paymentId,
    reference,
    where: callerWhere,
    order,
    pageSize,
  }: ListPaymentsFilters,
): Promise<Payment[]> {
  await xeroClient.authenticate();

  // Build where clause for filtering
  const whereConditions: string[] = [];

  if (invoiceId) {
    whereConditions.push(`Invoice.InvoiceID==guid("${invoiceId}")`);
  }
  if (invoiceNumber) {
    whereConditions.push(`Invoice.InvoiceNumber=="${invoiceNumber}"`);
  }
  if (paymentId) {
    whereConditions.push(`PaymentID==guid("${paymentId}")`);
  }
  if (reference) {
    whereConditions.push(`Reference=="${reference}"`);
  }
  if (callerWhere) {
    whereConditions.push(callerWhere);
  }

  // Combine conditions
  const where =
    whereConditions.length > 0 ? whereConditions.join(" AND ") : undefined;

  const response = await xeroClient.accountingApi.getPayments(
    xeroClient.tenantId,
    undefined, // ifModifiedSince
    where,
    order ?? "UpdatedDateUTC DESC",
    page, // page
    pageSize ?? 10,
    getClientHeaders(), // options
  );

  return response.body.payments ?? [];
}

/**
 * List payments from Xero
 */
export async function listXeroPayments(
  page: number = 1,
  filters: ListPaymentsFilters = {},
): Promise<XeroClientResponse<Payment[]>> {
  try {
    const payments = await getPayments(page, filters);

    return {
      result: payments,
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
