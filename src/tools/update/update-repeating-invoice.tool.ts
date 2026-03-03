import { z } from "zod";
import { updateXeroRepeatingInvoice } from "../../handlers/update-xero-repeating-invoice.handler.js";
import { CreateXeroTool } from "../../helpers/create-xero-tool.js";
import { RepeatingInvoice } from "xero-node";

const statusMap: Record<string, RepeatingInvoice.StatusEnum> = {
  DRAFT: RepeatingInvoice.StatusEnum.DRAFT,
  AUTHORISED: RepeatingInvoice.StatusEnum.AUTHORISED,
  DELETED: RepeatingInvoice.StatusEnum.DELETED,
};

const UpdateRepeatingInvoiceTool = CreateXeroTool(
  "update-repeating-invoice",
  "Update a repeating invoice template in Xero. \
  Use status DELETED to permanently disable and remove a repeating invoice. \
  This action cannot be undone.",
  {
    repeatingInvoiceId: z
      .string()
      .describe("The ID of the repeating invoice to update."),
    status: z
      .enum(["DRAFT", "AUTHORISED", "DELETED"])
      .describe(
        "The new status. Use DELETED to disable and remove the repeating invoice.",
      ),
  },
  async ({
    repeatingInvoiceId,
    status,
  }: {
    repeatingInvoiceId: string;
    status: string;
  }) => {
    const statusEnum = statusMap[status];
    if (!statusEnum) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Invalid status: ${status}. Must be one of: DRAFT, AUTHORISED, DELETED`,
          },
        ],
      };
    }

    const result = await updateXeroRepeatingInvoice(
      repeatingInvoiceId,
      statusEnum,
    );
    if (result.isError) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error updating repeating invoice: ${result.error}`,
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
            `Repeating invoice updated successfully:`,
            `ID: ${invoice?.repeatingInvoiceID}`,
            `Contact: ${invoice?.contact?.name}`,
            `Status: ${invoice?.status}`,
            `Total: ${invoice?.total}`,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    };
  },
);

export default UpdateRepeatingInvoiceTool;
