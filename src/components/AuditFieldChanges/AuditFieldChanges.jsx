import { financialReference } from "../../utils/financialReference";
import DetailsGrid from "../DetailsGrid/DetailsGrid";
import React from "react";
import CurrencyChangeContext from "./CurrencyChangeContext";
import styles from "./AuditFieldChanges.module.scss";
import comparison from "../ActivityHistory/HistoryComparison.module.scss";
const labels = {
  signatureStatusId: "Signature status", employeeId: "Named signer", signatureDate: "Signature date", signature: "Signature content",
  costTypeId: "Type", costId: "Category", costDescription: "Description",
  noOfUnits: "Units", frequencyMonths: "Frequency (months)", unitPrice: "Unit price",
  percentageCharging: "Percentage charged", amountLocalCurrency: "Local amount",
  amountReportingCurrency: "Reporting amount (SEK field)", amountGBP: "GBP amount", amountEuro: "EUR amount",
  plannedAmount: "Planned amount", note: "Note",
  paymentOrderId: "Payment order", costDetailId: "Cost detail", amount: "Amount", memo: "Memo",
  transactionId: "Header transaction", paymentOrderDate: "Payment-order date/time",
  numberOfTransactions: "Number of transactions", paymentOrderDescription: "Description", message: "Message",
  organizationId: "Organization", budgetId: "Budget",
  financierOrganizationId: "Financier organization", transactionStatusId: "Business status",
  appliedForAmount: "Applied-for amount", firstShareAmount: "First-share amount",
  approvedAmount: "Approved amount", ownContribution: "Own contribution",
  secondShareAmount: "Second-share amount", datePlanned: "Planned date/time", okStatus: "OK status",
  budgetName: "Budget name", budgetDescription: "Description", budgetPreparationDate: "Preparation date/time",
  totalAmount: "Budget total", budgetLimitCurrencyId: "Budget limit currency confirmation", projectId: "Project", localCurrencyId: "Local currency",
  localCurrencyToGbpId: "GBP target currency", reportingCurrencySekId: "Reporting currency", reportingCurrencyEurId: "EUR target currency",
  localExchangeRateToGbpId: "Local-to-GBP exchange rate",
  reportingExchangeRateSekId: "SEK reporting exchange rate", reportingExchangeRateEurId: "EUR reporting exchange rate",
};
export const formatFieldValue = (value, type, field) => {
  if (type === "REDACTED") return "Values not retained";
  if (value == null) return "Not set";
  if (value === "") return "Empty text";
  if (type === "REFERENCE" && typeof value === "object") {
    const label = [value.label, value.capturedName, value.documentName, value.projectName, value.name].find(item => typeof item === "string" && item.trim());
    const reference = financialReference(field, value.id);
    if (!label && reference) return reference;
    return label ? `${label}${value.id != null ? ` (ID ${value.id})` : ""}` : value.id != null ? `ID ${value.id} · Name not recorded` : "Not set";
  }
  // Preserve decimal precision and local date/time without timezone conversion.
  if (typeof value === "string") return type === "LOCAL_DATETIME" ? value.replace("T", " ") : value;
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};
export default function AuditFieldChanges({ event }) {
  if (event.action !== "UPDATE" && !(event.entityType === "COST_DETAIL_ALLOCATION" && event.action === "RESTORE")) return null;
  if (event.fieldChangesVersion != null && event.fieldChangesVersion !== 1) return <p>Field changes use an unsupported format (version {String(event.fieldChangesVersion)}).</p>;
  const changes = Array.isArray(event.fieldChanges) ? event.fieldChanges.filter((change) => change && typeof change === "object") : [];
  if (!changes.length) return <><CurrencyChangeContext context={event.budgetCurrencyChangeContext} /><p>No field changes recorded.</p></>;
  return <><CurrencyChangeContext context={event.budgetCurrencyChangeContext} /><DetailsGrid className={styles.changes} aria-label="Updated fields">
    {changes.map((change, index) => <div className={styles.change} key={`${change.field}-${index}`}>
      <dt>{["PAYMENT_ORDER_LINE", "COST_DETAIL_ALLOCATION"].includes(event.entityType) && change.field === "transactionId" ? "Transaction" : labels[change.field] || change.field || "Unknown field"}</dt>
      {change.type === "REDACTED" || (event.entityType === "SIGNATURE" && change.field === "signature") ?
        <dd>Signature content changed; values not retained.</dd> : <>
      <dd className={comparison.cell}><span className={comparison.label}>Before</span><span className={comparison.value}>{formatFieldValue(change.oldValue, change.type, change.field)}</span></dd>
      <dd className={comparison.cell}><span className={comparison.label}>After</span><span className={comparison.value}>{formatFieldValue(change.newValue, change.type, change.field)}</span></dd>
      </>}
    </div>)}
  </DetailsGrid></>;
}
