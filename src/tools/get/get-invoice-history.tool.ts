import { z } from "zod";
import { getXeroInvoiceHistory } from "../../handlers/get-xero-invoice-history.handler.js";
import { DeepLinkType, getDeepLink } from "../../helpers/get-deeplink.js";
import { CreateXeroTool } from "../../helpers/create-xero-tool.js";

const GetInvoiceHistoryTool = CreateXeroTool(
  "get-invoice-history",
  "Get the history/notes for an invoice in Xero. Returns all history records including user-added notes and system events.",
  {
    invoiceId: z.string().describe("The ID of the invoice to get history for."),
  },
  async ({ invoiceId }: { invoiceId: string }) => {
    const result = await getXeroInvoiceHistory(invoiceId);

    if (result.isError) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error getting invoice history: ${result.error}`,
          },
        ],
      };
    }

    const records = result.result;
    const deepLink = await getDeepLink(DeepLinkType.INVOICE, invoiceId);

    if (records.length === 0) {
      return {
        content: [
          {
            type: "text" as const,
            text: [
              "No history records found for this invoice.",
              deepLink ? `Link to view: ${deepLink}` : null,
            ]
              .filter(Boolean)
              .join("\n"),
          },
        ],
      };
    }

    const formatted = records
      .map((r) => {
        const date = r.dateUTC
          ? new Date(r.dateUTC).toISOString()
          : "Unknown date";
        const user = r.user ?? "System";
        const changes = r.changes ?? "";
        const details = r.details ?? "";
        return `[${date}] ${user}${changes ? ` - ${changes}` : ""}${details ? `\n  ${details}` : ""}`;
      })
      .join("\n\n");

    return {
      content: [
        {
          type: "text" as const,
          text: [
            `Found ${records.length} history record(s):`,
            "",
            formatted,
            deepLink ? `\nLink to view: ${deepLink}` : null,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    };
  },
);

export default GetInvoiceHistoryTool;
