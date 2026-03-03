import { z } from "zod";
import { addXeroInvoiceHistory } from "../../handlers/add-xero-invoice-history.handler.js";
import { DeepLinkType, getDeepLink } from "../../helpers/get-deeplink.js";
import { CreateXeroTool } from "../../helpers/create-xero-tool.js";

const AddInvoiceHistoryTool = CreateXeroTool(
  "add-invoice-history",
  "Add a note to an invoice's history in Xero. Works on invoices in any status.",
  {
    invoiceId: z.string().describe("The ID of the invoice to add a note to."),
    note: z
      .string()
      .describe("The note text to add to the invoice history."),
  },
  async ({ invoiceId, note }: { invoiceId: string; note: string }) => {
    const result = await addXeroInvoiceHistory(invoiceId, note);

    if (result.isError) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error adding note to invoice: ${result.error}`,
          },
        ],
      };
    }

    const deepLink = await getDeepLink(DeepLinkType.INVOICE, invoiceId);

    return {
      content: [
        {
          type: "text" as const,
          text: [
            "Note added to invoice successfully.",
            `Note: ${result.result.details}`,
            deepLink ? `Link to view: ${deepLink}` : null,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    };
  },
);

export default AddInvoiceHistoryTool;
