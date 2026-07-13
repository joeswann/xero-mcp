import { Invoice } from "xero-node";
import { z } from "zod";
import { listXeroInvoices, getOnlineInvoiceUrl } from "../../handlers/list-xero-invoices.handler.js";
import { CreateXeroTool } from "../../helpers/create-xero-tool.js";
import { formatLineItem } from "../../helpers/format-line-item.js";

const ListInvoicesTool = CreateXeroTool(
  "list-invoices",
  "List invoices in Xero. This includes Draft, Submitted, and Paid invoices. \
  Ask the user if they want to see invoices for a specific contact, \
  invoice number, or to see all invoices before running. \
  Ask the user if they want the next page of invoices after running this tool \
  if 10 invoices are returned. \
  If they want the next page, call this tool again with the next page number \
  and the contact or invoice number if one was provided in the previous call.",
  {
    page: z.number(),
    contactIds: z.array(z.string()).optional(),
    invoiceNumbers: z
      .array(z.string())
      .optional()
      .describe("If provided, invoice line items will also be returned"),
    where: z.string().optional().describe('Xero where clause, e.g. Status=="AUTHORISED"'),
    order: z.string().optional().describe('Sort order, e.g. "Date ASC" or "DueDate DESC"'),
    pageSize: z.number().optional().describe("Results per page (default 10, max 1000)"),
    statuses: z.array(z.string()).optional().describe("Filter by status: DRAFT, SUBMITTED, AUTHORISED, PAID, VOIDED"),
    fromDate: z.string().optional().describe("Only invoices dated on/after YYYY-MM-DD"),
    toDate: z.string().optional().describe("Only invoices dated on/before YYYY-MM-DD"),
  },
  async ({ page, contactIds, invoiceNumbers, where, order, pageSize, statuses, fromDate, toDate }) => {
    const response = await listXeroInvoices(page, contactIds, invoiceNumbers, {
      where, order, pageSize, statuses, fromDate, toDate,
    });
    if (response.error !== null) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error listing invoices: ${response.error}`,
          },
        ],
      };
    }

    const invoices = response.result;
    const returnLineItems = (invoiceNumbers?.length ?? 0) > 0;

    // Fetch online invoice URLs when specific invoices are requested
    const onlineUrls = new Map<string, string>();
    if (returnLineItems && invoices) {
      await Promise.all(
        invoices.map(async (invoice) => {
          if (invoice.invoiceID && invoice.status === Invoice.StatusEnum.AUTHORISED) {
            try {
              const url = await getOnlineInvoiceUrl(invoice.invoiceID);
              if (url) onlineUrls.set(invoice.invoiceID, url);
            } catch {
              // Skip if online URL not available
            }
          }
        }),
      );
    }

    return {
      content: [
        {
          type: "text" as const,
          text: `Found ${invoices?.length || 0} invoices:`,
        },
        ...(invoices?.map((invoice) => ({
          type: "text" as const,
          text: [
            `Invoice ID: ${invoice.invoiceID}`,
            `Invoice: ${invoice.invoiceNumber}`,
            invoice.reference ? `Reference: ${invoice.reference}` : null,
            `Type: ${invoice.type || "Unknown"}`,
            `Status: ${invoice.status || "Unknown"}`,
            invoice.contact
              ? `Contact: ${invoice.contact.name} (${invoice.contact.contactID})`
              : null,
            invoice.date ? `Date: ${invoice.date}` : null,
            invoice.dueDate ? `Due Date: ${invoice.dueDate}` : null,
            invoice.lineAmountTypes
              ? `Line Amount Types: ${invoice.lineAmountTypes}`
              : null,
            invoice.subTotal ? `Sub Total: ${invoice.subTotal}` : null,
            invoice.totalTax ? `Total Tax: ${invoice.totalTax}` : null,
            `Total: ${invoice.total || 0}`,
            invoice.totalDiscount
              ? `Total Discount: ${invoice.totalDiscount}`
              : null,
            invoice.currencyCode ? `Currency: ${invoice.currencyCode}` : null,
            invoice.currencyRate
              ? `Currency Rate: ${invoice.currencyRate}`
              : null,
            invoice.updatedDateUTC
              ? `Last Updated: ${invoice.updatedDateUTC}`
              : null,
            invoice.fullyPaidOnDate
              ? `Fully Paid On: ${invoice.fullyPaidOnDate}`
              : null,
            invoice.amountDue ? `Amount Due: ${invoice.amountDue}` : null,
            invoice.amountPaid ? `Amount Paid: ${invoice.amountPaid}` : null,
            invoice.amountCredited
              ? `Amount Credited: ${invoice.amountCredited}`
              : null,
            invoice.invoiceID && onlineUrls.has(invoice.invoiceID)
              ? `Online URL: ${onlineUrls.get(invoice.invoiceID)}`
              : null,
            invoice.hasErrors ? "Has Errors: Yes" : null,
            invoice.isDiscounted ? "Is Discounted: Yes" : null,
            returnLineItems
              ? `Line Items: ${invoice.lineItems?.map(formatLineItem)}`
              : null,
          ]
            .filter(Boolean)
            .join("\n"),
        })) || []),
      ],
    };
  },
);

export default ListInvoicesTool;
