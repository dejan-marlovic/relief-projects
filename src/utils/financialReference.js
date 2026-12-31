const labels = {
  TRANSACTION: "Transaction", PAYMENT_ORDER: "Payment order", BUDGET: "Budget",
  transactionId: "Transaction", paymentOrderId: "Payment order", budgetId: "Budget",
  originBudgetId: "Budget", targetBudgetId: "Budget", executableBudgetId: "Budget",
  costDetailId: "Cost detail", targetCostDetailId: "Cost detail", recipientId: "Recipient",
  originalReceiptId: "Funding receipt", replacesReceiptId: "Funding receipt", replacementReceiptId: "Funding receipt",
  originalPaymentId: "Outgoing payment", replacesPaymentId: "Outgoing payment", replacementPaymentId: "Outgoing payment",
};

export function financialReference(field, id) {
  if (!Object.prototype.hasOwnProperty.call(labels, field) || id == null || !String(id).trim()) return null;
  return `${labels[field]} #${id}`;
}
