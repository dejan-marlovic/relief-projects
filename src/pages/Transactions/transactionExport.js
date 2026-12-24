import { currentReview } from "../../components/ReviewAttribution/ReviewAttribution";
import { receiptStatus } from "../../utils/fundingReceipts";
import { paymentStatus } from "../../utils/outgoingPayments";
import { fundingExcel } from "../../utils/transactionFunding";
import { summaryAmount } from "../../utils/paymentFunding";

const unavailable = "Unavailable";
export const amountFormat = "#,##0.000###";

// Keep the number of concurrent requests independent of the selection size.
export async function inBatches(items, load) {
  const result = [];
  for (let i = 0; i < items.length; i += 5) {
    result.push(...await Promise.all(items.slice(i, i + 5).map(load)));
  }
  return result;
}

async function reviewer(get, tx, entityType = "TRANSACTION") {
  if (tx.lifecycleStatus !== "APPROVED") return null;
  for (let page = 0; ; page++) {
    const data = await get(`audit-events?entityType=${entityType}&entityId=${tx.id}&includeChildren=false&page=${page}&size=50`);
    if (!Array.isArray(data?.content)) return null;
    const transition = data.content.find(event => event.entityType === entityType &&
      String(event.entityId) === String(tx.id) && event.previousState && event.newState &&
      event.previousState !== event.newState);
    if (transition) {
      const { approval } = currentReview([transition], tx.lifecycleStatus);
      return approval && { name: approval.actor.displayName, at: transition.occurredAt };
    }
    if (!data.content.length || !(page + 1 < data.totalPages)) return null;
  }
}

export async function loadFinance(get, projectId, transactions) {
  const [project, orders] = await Promise.all([
    get(`projects/${projectId}`), get(`payment-orders/project/${projectId}`),
  ]);
  if (!Array.isArray(orders)) throw new Error("Cannot verify project payment orders.");
  const selected = new Set(transactions.map(tx => String(tx.id)));
  const funding = await inBatches(transactions, async tx => {
    const { summary } = await get(`transactions/${tx.id}/funding-receipts?page=0&size=20`);
    if (!summary) throw new Error(`Missing receipt summary for transaction ${tx.id}.`);
    return { tx, summary, approval: await reviewer(get, tx) };
  });
  const payments = await inBatches(orders, async order => {
    const lines = await get(`payment-order-lines/payment-order/${order.id}`);
    if (!Array.isArray(lines)) throw new Error(`Missing lines for order ${order.id}.`);
    const ids = new Set([order.transactionId, ...lines.map(line => line.transactionId)]
      .filter(id => id != null).map(String));
    const links = [...ids].filter(id => selected.has(id));
    if (!links.length) return null;
    const { summary, eligibility } = await get(`payment-orders/${order.id}/payments?page=0&size=20`);
    if (!summary) throw new Error(`Missing payment summary for order ${order.id}.`);
    return { order, summary, approval: await reviewer(get, order, "PAYMENT_ORDER"), links, shared: ids.size > 1, recipient: eligibility?.recipient };
  });
  return { code: project?.projectCode?.trim(), funding, payments: payments.filter(Boolean) };
}

function cash(summary, keys) {
  const totals = summary.returns;
  const groups = totals?.totalsByCurrency || [];
  const values = groups.length ? groups : [totals];
  return values.map(group => [
    group?.recordedLabel || "No recorded currency",
    ...keys.map(key => fundingExcel(group?.[key])),
    totals?.status?.replaceAll("_", " ") || unavailable,
  ]);
}

export function addFinanceSheets(workbook, finance, context, styles) {
  function sheet(name, guidance, columns, rows, amounts) {
    const ws = workbook.addWorksheet(name, {
      views: [{ state: "frozen", xSplit: 1, ySplit: 4 }],
      pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:4" },
    });
    ws.columns = columns.map(([, width]) => ({ width }));
    [name, context, guidance].forEach((value, i) => {
      ws.mergeCells(i + 1, 1, i + 1, columns.length);
      const cell = ws.getCell(i + 1, 1);
      cell.value = value;
      if (!i) styles.title(cell);
      else {
        cell.font = { color: { argb: "FF204969" }, italic: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF4FA" } };
      }
      cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
      ws.getRow(i + 1).height = i === 2 ? 40 : 30;
    });
    styles.header(ws.addRow(columns.map(([title]) => title)));
    ws.getRow(4).height = 40;
    rows.forEach((values, i) => {
      const row = ws.addRow(values.map(value => typeof value === "string" ? styles.clean(value) : value));
      styles.data(row, i);
      row.height = Math.min(405, Math.max(42, ...values.map((v, j) =>
        16 * Math.ceil(String(v).length / (columns[j][1] - 4)))));
      amounts.forEach(n => {
        const cell = row.getCell(n);
        cell.numFmt = amountFormat;
        cell.alignment = { horizontal: "right", vertical: "top", wrapText: true };
      });
    });
    if (rows.length) ws.autoFilter = { from: "A4", to: { row: 4 + rows.length, column: columns.length } };
    else ws.addRow(["No linked orders"]);
  }

  sheet("Funding receipts",
    "Totals include all pages and exclude voided entries. Remaining and excess compare gross receipts with approval. Net retained deducts returns. Unavailable amounts are unknown.",
    [["Transaction ID",18],["Approval status",18],["Approved by",26],["Approval time (ISO)",30],
      ["Receipt status",23],["Recorded currency",19],["Gross received",18],["Returned to financier",19],
      ["Net retained",18],["Return summary",19],["Remaining to receive",18],["Excess received",18],
      ["Funding label (manual)",26],["OK flag (manual)",16]],
    finance.funding.flatMap(({ tx, approval, summary }) =>
      cash(summary, ["grossReceived","returnedToFinancier","netRetained"]).map((row, i) => [
        tx.id, tx.lifecycleStatus || unavailable, approval?.name || (tx.lifecycleStatus === "APPROVED" ? unavailable : "-"),
        approval?.at || (tx.lifecycleStatus === "APPROVED" ? unavailable : "-"), receiptStatus(summary.status),
        ...row, i ? "" : fundingExcel(summary.remainingToReceive), i ? "" : fundingExcel(summary.excessReceived),
        styles.status(tx.transactionStatusId), tx.okStatus || "Not specified",
      ])), [7,8,9,11,12]);

  sheet("Payment orders",
    "Amounts cover the entire order, including any other transactions. Cash is split by recorded currency. Order commitments and balances appear once per order. Returns reduce net paid without restoring spending authority.",
    [["Payment order ID",18],["Selected transaction IDs",22],["Scope",20],["Description",38],
      ["Order status",16],["Recipient",26],["Payment status",22],["Recorded currency",18],
      ["Gross paid",17],["Returned by recipient",18],["Net paid",17],["Return summary",19],
      ["Order currency (current)",18],["Order amount",17],["Order remaining",17],["Order excess",17],
      ["Order approved by",26],["Approval time (ISO)",30]],
    finance.payments.flatMap(({ order, links, shared, recipient, summary, approval }) =>
      cash(summary, ["grossPaid","returnedFromRecipient","netPaid"]).map((row, i) => [
        order.id, links.join(", "), shared ? "Multiple transactions" : "Single transaction",
        order.paymentOrderDescription || unavailable, order.lifecycleStatus || unavailable,
        recipient?.organizationName || unavailable, paymentStatus(summary.status), ...row,
        ...(i ? ["","","",""] : [order.amountSummary?.currency?.name || unavailable,
          fundingExcel(summaryAmount(order)), fundingExcel(summary.orderRemaining), fundingExcel(summary.orderExcess)]),
        approval?.name || (order.lifecycleStatus === "APPROVED" ? unavailable : "-"),
        approval?.at || (order.lifecycleStatus === "APPROVED" ? unavailable : "-"),
      ])), [9,10,11,14,15,16]);
}
