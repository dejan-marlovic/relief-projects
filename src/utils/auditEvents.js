import { financialReference } from "./financialReference";

export const AUDIT_ACTION_LABELS = {
  CREATE: "Created",
  VOID: "Voided",
  UPDATE: "Updated",
  SUBMIT: "Submitted",
  APPROVE: "Approved",
  RETURN: "Returned",
  DELETE: "Deleted",
  RESTORE: "Restored",
};

export const hasAuditTransition = (event) =>
  !["RECIPIENT_RETURN", "FUNDING_RETURN", "OUTGOING_PAYMENT", "FUNDING_RECEIPT", "PAYMENT_ORDER_LINE", "COST_DETAIL_ALLOCATION", "COST_DETAIL", "SIGNATURE", "RECIPIENT"].includes(event.entityType) &&
  !["CREATE", "UPDATE", "DELETE", "RESTORE"].includes(event.action) &&
  Boolean(event.previousState && event.newState);

export const auditActionLabel = (event) => {
  const label = AUDIT_ACTION_LABELS[event.action] || event.action || "—";
  if (event.entityType === "RECIPIENT_RETURN") return `Return from recipient #${event.entityId} ${label.toLowerCase()}`;
  if (event.entityType === "FUNDING_RETURN") return `Return to financier #${event.entityId} ${label.toLowerCase()}`;
  if (event.entityType === "OUTGOING_PAYMENT") return `Outgoing payment #${event.entityId} ${label.toLowerCase()}`;
  if (event.entityType === "FUNDING_RECEIPT") return `Funding receipt #${event.entityId} ${label.toLowerCase()}`;
  if (event.entityType === "COST_DETAIL") {
    const moved = event.previousParentBudgetId != null && event.parentBudgetId != null &&
      String(event.previousParentBudgetId) !== String(event.parentBudgetId);
    return `Cost detail #${event.entityId} ${moved ? "moved" : label.toLowerCase()}`;
  }
  if (event.entityType === "COST_DETAIL_ALLOCATION") {
    const moved = event.previousParentTransactionId != null && event.parentTransactionId != null &&
      String(event.previousParentTransactionId) !== String(event.parentTransactionId);
    const action = moved ? (event.action === "RESTORE" ? "restored and moved" : "moved")
      : event.action === "CREATE" ? "added" : label.toLowerCase();
    return `Allocation #${event.entityId} ${action}`;
  }
  if (!["PAYMENT_ORDER_LINE", "SIGNATURE", "RECIPIENT"].includes(event.entityType)) return label;
  const moved = event.previousParentPaymentOrderId != null && event.parentPaymentOrderId != null &&
    String(event.previousParentPaymentOrderId) !== String(event.parentPaymentOrderId);
  return `${event.entityType === "RECIPIENT" ? "Recipient" : event.entityType === "SIGNATURE" ? "Signature" : "Line"} #${event.entityId} ${moved ? "moved" : label.toLowerCase()}`;
};

export const uniqueAuditEvents = (events) => {
  const seen = new Set();
  return events.filter((event) => {
    if (seen.has(event.id)) return false;
    seen.add(event.id);
    return true;
  });
};

export const auditRecordName = event => {
  const context = event.recipientReturnContext || event.fundingReturnContext || event.outgoingPaymentContext || event.fundingReceiptContext;
  const party = context?.organization || context?.financier;
  const titleField = { BUDGET: "budgetName", TRANSACTION: "transactionDescription", PAYMENT_ORDER: "paymentOrderDescription" }[event.entityType];
  const titleChange = titleField && event.fieldChanges?.find(change => change.field === titleField);
  const capturedTitle = typeof titleChange?.newValue === "string" ? titleChange.newValue : null;
  return [
    event.entityName, capturedTitle, event.costDetailContext?.costDescription,
    event.allocationContext?.costDetail?.label, event.lineContext?.costDetail?.label,
    event.recipientContext?.organization?.label, event.signatureContext?.employee?.label,
    party?.label, party?.name,
  ].find(name => typeof name === "string" && name.trim())
    || financialReference(event.entityType, event.entityId)
    || (event.entityId != null && auditActionLabel(event).includes(`#${event.entityId}`) ? null : "Name not recorded");
};
