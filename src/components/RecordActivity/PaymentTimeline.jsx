import { releaseLabel } from "../CommitmentRelease/CommitmentRelease";
import { useReviewTarget } from "../ProjectCloseout/CloseoutNavigation";
import React from "react";
import { summaryAmount } from "../../utils/paymentFunding";
import { paymentStatus } from "../../utils/outgoingPayments";
import ActionButton from "../ActionButton/ActionButton";
import { ErrorState } from "../ReadState/ReadState";
import { FinancialStep as Section, FinancialTimeline, FinancialOverview, financialAmount, recordedAmounts } from "./FinancialTimeline";

export default function PaymentTimeline({ order, summary, loading, recipient, error, retry, payments, returns, children }) {
  const target = useReviewTarget();
  const totals = summary?.returns;
  const recorded = recordedAmounts(totals, loading);
  const approved = order.lifecycleStatus === "APPROVED";
  const orderTotal = financialAmount(summaryAmount(order), order.amountSummary?.currency?.name);
  const metrics = [
    [approved ? "Approved" : "Order amount", orderTotal],
    ["Gross paid", recorded("grossPaid")],
    ["Returned", recorded("returnedFromRecipient")],
    ["Net paid", recorded("netPaid")],
  ];
  return <FinancialTimeline>
    <FinancialOverview metrics={metrics} label="Payment overview" />
    {error && <ErrorState>{error} <ActionButton type="button" onClick={retry}>Reload overview</ActionButton></ErrorState>}
    <Section number={1} title="Payment order" summary={order.lifecycleStatus || "DRAFT"}
      description="Check the order and its approval before recording a payment.">
      {recipient && <p>Recipient · <strong>{recipient}</strong></p>}
      <a href={`/payment-orders/${order.id}/report`} target="_blank" rel="noopener noreferrer">View / print payment-order report</a>
    </Section>
    <Section initiallyOpen={target?.record === String(order?.id)} number={2} title="Outgoing payments" summary={summary ? [paymentStatus(summary.status), releaseLabel(summary.release)].filter(Boolean).join(" \u00b7 ") : loading ? "Loading…" : "Unavailable"}
      description="Review or record money paid to the recipient, or review a payment commitment release.">
      {payments}
    </Section>
    <Section number={3} title="Recipient returns" summary={totals?.recordedCount != null ? `${totals.recordedCount} recorded` : recorded("returnedFromRecipient")}
      description="Choose the original payment to record or correct a return. Returns reduce net paid without increasing spending capacity.">
      {returns}
    </Section>
    <Section number={4} title="Supporting evidence and history" summary="Order records"
      description="Check documents, approval decisions and corrections for this order.">
      {children}
    </Section>
  </FinancialTimeline>;
}
