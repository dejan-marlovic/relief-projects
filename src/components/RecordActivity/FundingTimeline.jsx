import { releaseLabel } from "../CommitmentRelease/CommitmentRelease";
import { useReviewTarget } from "../ProjectCloseout/CloseoutNavigation";
import React from "react";
import { receiptStatus } from "../../utils/fundingReceipts";
import { fundingCurrencyLabel } from "../../utils/transactionFunding";
import ActionButton from "../ActionButton/ActionButton";
import { ErrorState } from "../ReadState/ReadState";
import { FinancialStep, FinancialTimeline, FinancialOverview, financialAmount, recordedAmounts } from "./FinancialTimeline";

export default function FundingTimeline({ transaction, financier, budget, summary, loading, error, retry, receipts, returns, assignments, children }) {
  const target = useReviewTarget();
  const totals = summary?.returns;
  const recorded = recordedAmounts(totals, loading);
  const currency = fundingCurrencyLabel(transaction.fundingCurrency);
  const approved = transaction.lifecycleStatus === "APPROVED";
  const metrics = [
    [approved ? "Approved funding" : "Requested funding", financialAmount(approved ? transaction.approvedAmount : transaction.appliedForAmount, currency)],
    ["Gross received", recorded("grossReceived")],
    ["Returned", recorded("returnedToFinancier")],
    ["Net retained", recorded("netRetained")],
  ];
  return <FinancialTimeline>
    <FinancialOverview metrics={metrics} label="Funding overview" />
    {error && <ErrorState>{error} <ActionButton type="button" onClick={retry}>Reload overview</ActionButton></ErrorState>}
    <FinancialStep number={1} title="Funding plan" summary={transaction.lifecycleStatus || "DRAFT"}
      description="Check the financier and budget. Use Allocations on the transaction row to review planned costs.">
      <p>Financier · <strong>{financier}</strong></p>
      <p>Budget · <strong>{budget}</strong></p>
      {assignments}
    </FinancialStep>
    <FinancialStep initiallyOpen={target?.record === String(transaction?.id)} number={2} title="Funding receipts" summary={summary ? [receiptStatus(summary.status), releaseLabel(summary.release)].filter(Boolean).join(" \u00b7 ") : loading ? "Loading…" : "Unavailable"}
      description="Review or record money received from the financier, or review a funding commitment release.">
      {receipts}
    </FinancialStep>
    <FinancialStep number={3} title="Returns to financier" summary={totals?.recordedCount != null ? `${totals.recordedCount} recorded` : recorded("returnedToFinancier")}
      description="Choose the original receipt to record or correct a return. Returns reduce net retained without changing gross receipts.">
      {returns}
    </FinancialStep>
    <FinancialStep number={4} title="Supporting evidence and history" summary="Transaction records"
      description="Check linked documents, decisions and corrections for this transaction.">
      {children}
    </FinancialStep>
  </FinancialTimeline>;
}
