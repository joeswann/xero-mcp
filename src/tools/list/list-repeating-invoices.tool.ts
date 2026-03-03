import { z } from "zod";
import { listXeroRepeatingInvoices } from "../../handlers/list-xero-repeating-invoices.handler.js";
import { CreateXeroTool } from "../../helpers/create-xero-tool.js";
import { formatLineItem } from "../../helpers/format-line-item.js";

const ListRepeatingInvoicesTool = CreateXeroTool(
  "list-repeating-invoices",
  "List all repeating invoice templates in Xero. \
  Returns details including contact, schedule, line items, status, and next scheduled date.",
  {},
  async () => {
    const response = await listXeroRepeatingInvoices();
    if (response.error !== null) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error listing repeating invoices: ${response.error}`,
          },
        ],
      };
    }

    const invoices = response.result;

    return {
      content: [
        {
          type: "text" as const,
          text: `Found ${invoices?.length || 0} repeating invoices:`,
        },
        ...(invoices?.map((invoice) => ({
          type: "text" as const,
          text: [
            `Repeating Invoice ID: ${invoice.repeatingInvoiceID}`,
            `Type: ${invoice.type || "Unknown"}`,
            `Status: ${invoice.status || "Unknown"}`,
            invoice.contact
              ? `Contact: ${invoice.contact.name} (${invoice.contact.contactID})`
              : null,
            invoice.reference ? `Reference: ${invoice.reference}` : null,
            invoice.currencyCode ? `Currency: ${invoice.currencyCode}` : null,
            invoice.schedule?.unit
              ? `Schedule: Every ${invoice.schedule.period || 1} ${invoice.schedule.unit}`
              : null,
            invoice.schedule?.startDate
              ? `Start Date: ${invoice.schedule.startDate}`
              : null,
            invoice.schedule?.nextScheduledDate
              ? `Next Scheduled: ${invoice.schedule.nextScheduledDate}`
              : null,
            invoice.schedule?.endDate
              ? `End Date: ${invoice.schedule.endDate}`
              : "End Date: None (ongoing)",
            invoice.subTotal != null ? `Sub Total: ${invoice.subTotal}` : null,
            invoice.totalTax != null ? `Total Tax: ${invoice.totalTax}` : null,
            invoice.total != null ? `Total: ${invoice.total}` : null,
            invoice.lineItems?.length
              ? `Line Items:\n${invoice.lineItems.map(formatLineItem).join("\n---\n")}`
              : null,
          ]
            .filter(Boolean)
            .join("\n"),
        })) || []),
      ],
    };
  },
);

export default ListRepeatingInvoicesTool;
