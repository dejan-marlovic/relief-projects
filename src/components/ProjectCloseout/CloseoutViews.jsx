import RecordCard from "../RecordCard/RecordCard";
import DetailsGrid from "../DetailsGrid/DetailsGrid";
import AttentionNotice from "../AttentionNotice/AttentionNotice";
import { ErrorState } from "../ReadState/ReadState";
import GuidanceNote from "../GuidanceNote/GuidanceNote";
import React from "react";
import FundingReturnSummary from "../FundingReturns/FundingReturnSummary";
import RecipientReturnSummary from "../RecipientReturns/RecipientReturnSummary";
import styles from "./ProjectCloseout.module.scss";
export const readable = value => value ? String(value).toLowerCase().replaceAll("_", " ").replace(/^./, c => c.toUpperCase()) : "Not recorded";
export const stamp = value => value ? new Date(value).toLocaleString() : "Not recorded";
const attribution = value => value?.recordedAt ? `${stamp(value.recordedAt)} · ${value.recordedBy?.username || "Unknown user"}` : "Not recorded";
const evidenceNames = list => list?.length ? list.map(item => `${item.capturedName || "Document"} (#${item.documentId})`).join(", ") : "None";
export function DecisionSnapshot({ value, section }) {
  if (!value) return <p>No decision recorded.</p>;
  const a = value.acceptance || {}, c = value.closure, archive = value.archive || {};
  return <><DetailsGrid className={styles.fields}>
    {(!section || section === "acceptance") && <><dt>Acceptance</dt><dd>{readable(a.status)}{a.acceptedDate && ` · ${a.acceptedDate} · ${a.acceptedByLabel}`}{a.notApplicableReason && ` · ${a.notApplicableReason}`}</dd>
    <dt>Acceptance recorded</dt><dd>{attribution(a)}</dd><dt>Selected evidence</dt><dd>{evidenceNames(value.acceptanceEvidenceLabels)}</dd>
    </>}{(!section || section === "closeout") && <><dt>Administrative closeout</dt><dd>{value.closeoutStatus === "CLOSED" ? "Administrative closeout recorded" : value.closeoutStatus === "REOPENED" ? "Reopened" : "No closeout decision recorded"}{value.closeoutReviewRequired && " · Review required"}</dd>
    {c && <><dt>Closeout date</dt><dd>{c.closedDate}</dd><dt>Closeout reason</dt><dd>{c.reason}</dd><dt>Closeout recorded</dt><dd>{attribution(c)}</dd><dt>Outstanding-item explanation</dt><dd>{c.outstandingReason || "None recorded"}</dd><dt>Acceptance relied on</dt><dd>{readable(c.acceptanceAtClose?.status)} · {c.acceptanceAtClose?.acceptedDate || c.acceptanceAtClose?.notApplicableReason || "—"} {c.acceptanceAtClose?.acceptedByLabel}</dd><dt>Evidence relied on</dt><dd>{evidenceNames(c.evidenceLabelsAtClose)}</dd></>}
    </>}{(!section || section === "archive") && <><dt>Archive assertion</dt><dd>{archive.status === "MARKED_ARCHIVED" ? "Marked archived" : "Not recorded"}{archive.reviewRequired && " · Review required"}</dd>
    {archive.status === "MARKED_ARCHIVED" && <><dt>Archive date</dt><dd>{archive.archivedDate}</dd><dt>Physical archive reference</dt><dd>{archive.physicalArchiveReference}</dd><dt>Digital archive reference</dt><dd>{archive.digitalArchiveReference}</dd><dt>Archive note</dt><dd>{archive.archiveNote || "None"}</dd><dt>Archive recorded</dt><dd>{attribution(archive)}</dd></>}
  </>}</DetailsGrid>{!section && value.archiveReview && <ArchiveReview value={value} historical />}</>;
}
export function Observation({ value }) {
  if (!value) return <p>Observation unavailable.</p>;
  const coverage = value.coverage || {}, financial = coverage.financial || {};
  return <div>
    <p><strong>{value.status === "NO_RECORDED_WARNINGS" ? "No recorded warnings" : "Attention required"}</strong> · Observed {stamp(value.observedAt)}</p>
    <GuidanceNote className={styles.hint}>This is an observation, not a completeness certificate. Decision state and readiness are read separately; other workflows can change afterwards.</GuidanceNote>
    {financial.status !== "COMPLETE" && <ErrorState>Financial coverage is partial or unavailable. Missing diagnostics do not mean there are no warnings.</ErrorState>}
    <DetailsGrid className={styles.fields}>{[["Checklist coverage", readable(coverage.checklist)], ["Risk coverage", readable(coverage.risks)], ["Follow-up coverage", readable(coverage.followUps)], ["Financial coverage", `${readable(financial.status)} · ${financial.recordsAssessed ?? "Unknown"} assessed / ${financial.recordsConsidered ?? "Unknown"} considered`], ["Financial completion", "Not assessed by this feature"], ["Storage and filing contents", "Not checked"]].map(([label, text]) => <React.Fragment key={label}><dt>{label}</dt><dd>{text}</dd></React.Fragment>)}</DetailsGrid>
    <ul>{value.warnings?.map((warning, index) => <AttentionNotice as="li" key={`${warning.code}-${index}`}><strong>{readable(warning.code)} ({warning.count})</strong>: {warning.message}</AttentionNotice>)}</ul>
  </div>;
}
export function FinancialRow({ row }) {
  if (row.coverage !== "COMPLETE") return <RecordCard mode="static" className={styles.card}><h4>{readable(row.recordType)} · Restricted or unavailable</h4><p>Some diagnostics could not be assessed. This is not a zero-warning result.</p></RecordCard>;
  const s = row.summary || {}, payment = row.recordType === "PAYMENT", current = payment ? s.currentOrderConfiguration?.currency : s.currentFundingCurrency?.currency;
  const values = payment ? [["Paid",s.paidTotal],["Recipient commitments",s.recipientCommitment],["Recipient remaining",s.recipientRemaining],["Recipient excess",s.recipientExcess],["Order commitments",s.orderCommitment],["Order remaining",s.orderRemaining],["Order excess",s.orderExcess]] : [["Approved funding",s.approvedFunding],["Received",s.receivedTotal],["Remaining to receive",s.remainingToReceive],["Excess received",s.excessReceived]];
  if (s.release) {
    for (const pair of values) if (pair[0].toLowerCase().includes("remaining")) pair[0] += " before releases";
    values.push(["Approved releases", s.release.released], ["Remaining after releases", s.release.remaining]);
  }
  return <RecordCard mode="static" className={styles.card}><h4>{payment ? "Payment order" : "Transaction"} #{row.recordId} · {row.recordName || row.paymentOrderDescription || row.transactionDescription || "Name unavailable"} · {readable(row.status)}</h4><p>Current configuration: {current ? `${current.name} (#${current.id})` : "Currency unavailable"}</p>
    <DetailsGrid className={styles.fields}>{values.map(([label,value]) => <React.Fragment key={label}><dt>{label}</dt><dd>{value == null ? "Unavailable" : String(value)}</dd></React.Fragment>)}</DetailsGrid>
    {s.totalsByCurrency?.map(t => <p key={t.currencyId}>Recorded {t.recordedLabel} (#{t.currencyId}): {String(t.amount)}</p>)}
    {!payment && <><p>Funding comparisons use gross receipts; returns do not change the recorded closeout decision.</p><FundingReturnSummary summary={s.returns} /></>}
    {payment && <RecipientReturnSummary summary={s.returns} />}
    {payment && <GuidanceNote className={styles.hint}>Order remaining is not authorization to pay this recipient. This is an order-level diagnostic, not an amount attributed to this project.</GuidanceNote>}
    <ul>{s.issues?.map((issue,index) => <AttentionNotice as="li" key={index}>{issue.message || readable(issue.code)}</AttentionNotice>)}</ul>
  </RecordCard>;
}

export function ArchiveReview({ value, historical = false }) {
  const review = value.archiveReview || {}, observation = value.archiveReviewObservation;
  const basis = review.basis?.acceptance;
  return <section aria-label={historical ? "Recorded storage review" : "Digital storage review"}>
    <p>Storage review only: ten years after the confirmed donor final-report approval date. This is not a destruction deadline. Paper-storage timing remains unresolved.</p>
    <DetailsGrid className={styles.fields}>
      <dt>Review decision</dt><dd>{readable(review.status)}{review.reviewRequired && " · Basis needs confirmation"}</dd>
      {!historical && <><dt>Current acceptance basis</dt><dd>{value.acceptance?.acceptedDate || "No applicable date"} · {value.acceptance?.acceptedByLabel || "No accepting party recorded"}</dd>
      <dt>Unconfirmed candidate date</dt><dd>{observation?.candidateDate || "Unavailable"}</dd>
      <dt>Effective storage review date</dt><dd>{observation?.effectiveReviewDate || "Unavailable"}</dd>
      <dt>Due status</dt><dd>{observation ? readable(observation.dueState) : "Unavailable"}</dd>
      <dt>Observed business date</dt><dd>{observation?.businessDate || "Unavailable"} · {observation?.businessTimezone || "Timezone unavailable"}</dd></>}
      {review.reviewDate && <><dt>Recorded review date</dt><dd>{review.reviewDate}</dd></>}
      {basis && <><dt>Captured donor approval basis</dt><dd>{basis.acceptedDate} · {basis.acceptedByLabel}</dd><dt>Original acceptance attribution</dt><dd>{attribution(basis)}</dd><dt>Captured exact evidence</dt><dd>{evidenceNames(review.basis.evidenceLabels)}</dd></>}
      {review.reason && <><dt>Review decision reason</dt><dd>{review.reason}</dd><dt>Review decision recorded</dt><dd>{attribution(review)}</dd></>}
    </DetailsGrid>
    {!historical && observation?.issues?.map((issue, index) => <AttentionNotice key={index}>{issue.message}</AttentionNotice>)}
  </section>;
}
