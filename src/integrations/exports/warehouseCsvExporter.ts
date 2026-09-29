/**
 * What this file does:
 * Formats an approved extraction version into a mock warehouse-friendly CSV payload wrapper.
 * What calls it:
 * exportFactory.ts delegates DATA_WAREHOUSE_CSV exports here.
 * What it calls:
 * No other project modules.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Throwing away the raw structured payload after creating CSV text, which makes support and replay harder.
 */

type CsvLineItem = {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
};

export async function exportToWarehouseCsv(context: {
  document: { id: string; title: string; sourceFilename: string };
  version: {
    id: string;
    versionNumber: number;
    extractedData: {
      vendorName: string;
      invoiceNumber: string;
      totalAmount: number;
      lineItems: CsvLineItem[];
    };
  };
}) {
  const rows = [
    "vendor_name,invoice_number,total_amount,line_item_description,quantity,unit_price,amount",
    ...context.version.extractedData.lineItems.map((item) =>
      [
        context.version.extractedData.vendorName,
        context.version.extractedData.invoiceNumber,
        context.version.extractedData.totalAmount,
        item.description,
        item.quantity,
        item.unitPrice,
        item.amount,
      ].join(","),
    ),
  ];

  return {
    externalReference: `warehouse-${context.document.id}-${context.version.versionNumber}`,
    payload: {
      system: "DATA_WAREHOUSE_CSV",
      csv: rows.join("\n"),
      structured: context.version.extractedData,
    },
  };
}
