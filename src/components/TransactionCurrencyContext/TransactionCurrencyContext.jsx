import { HistoryChange } from "../ActivityHistory/HistoryComparison";
import React from "react";
import { fundingCurrencyLabel } from "../../utils/transactionFunding";

export default function TransactionCurrencyContext({ event }) {
  if (event.entityType !== "TRANSACTION") return null;
  const context = event.transactionCurrencyContext;
  if (!context) return <p>Historical currency observation not recorded.</p>;
  if (context.version !== 1) return <p>Currency observation uses an unsupported format.</p>;
  const label = (observation) => `${fundingCurrencyLabel(observation)}${observation?.budgetId != null ? ` · Budget #${observation.budgetId}` : ""}`;
  return <details><summary>Budget currency observed at this event: {label(context.current)}</summary>
    <HistoryChange label="Budget currency" hasBefore={Boolean(context.previous)} before={label(context.previous)} after={label(context.current)} />
    <p>This records the budget configuration at the event, not verified historical denomination.</p>
  </details>;
}
