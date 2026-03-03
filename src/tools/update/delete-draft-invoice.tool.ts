import { z } from "zod";
import { deleteXeroDraftInvoice } from "../../handlers/delete-xero-draft-invoice.handler.js";
import { CreateXeroTool } from "../../helpers/create-xero-tool.js";

const DeleteDraftInvoiceTool = CreateXeroTool(
  "delete-draft-invoice",
  "Delete a DRAFT invoice in Xero. Only works on invoices with DRAFT status. \
  Unlike voiding, deleting removes the invoice entirely. \
  This action cannot be undone.",
  {
    invoiceId: z.string().describe("The ID of the draft invoice to delete."),
  },
  async ({ invoiceId }: { invoiceId: string }) => {
    const result = await deleteXeroDraftInvoice(invoiceId);
    if (result.isError) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error deleting draft invoice: ${result.error}`,
          },
        ],
      };
    }

    const invoice = result.result;

    return {
      content: [
        {
          type: "text" as const,
          text: [
            "Draft invoice deleted successfully:",
            `ID: ${invoice?.invoiceID}`,
            `Invoice Number: ${invoice?.invoiceNumber}`,
            `Contact: ${invoice?.contact?.name}`,
            `Total: ${invoice?.total}`,
            `Status: ${invoice?.status}`,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    };
  },
);

export default DeleteDraftInvoiceTool;
