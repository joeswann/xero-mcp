import { z } from "zod";
import { voidXeroInvoice } from "../../handlers/void-xero-invoice.handler.js";
import { DeepLinkType, getDeepLink } from "../../helpers/get-deeplink.js";
import { CreateXeroTool } from "../../helpers/create-xero-tool.js";

const VoidInvoiceTool = CreateXeroTool(
  "void-invoice",
  "Void an invoice in Xero. Works on DRAFT, SUBMITTED, or AUTHORISED invoices. \
  This action cannot be undone. \
  When an invoice is voided, a deep link to the invoice in Xero is returned.",
  {
    invoiceId: z.string().describe("The ID of the invoice to void."),
  },
  async ({ invoiceId }: { invoiceId: string }) => {
    const result = await voidXeroInvoice(invoiceId);
    if (result.isError) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error voiding invoice: ${result.error}`,
          },
        ],
      };
    }

    const invoice = result.result;

    const deepLink = invoice.invoiceID
      ? await getDeepLink(DeepLinkType.INVOICE, invoice.invoiceID)
      : null;

    return {
      content: [
        {
          type: "text" as const,
          text: [
            "Invoice voided successfully:",
            `ID: ${invoice?.invoiceID}`,
            `Invoice Number: ${invoice?.invoiceNumber}`,
            `Contact: ${invoice?.contact?.name}`,
            `Total: ${invoice?.total}`,
            `Status: ${invoice?.status}`,
            deepLink ? `Link: ${deepLink}` : null,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    };
  },
);

export default VoidInvoiceTool;
