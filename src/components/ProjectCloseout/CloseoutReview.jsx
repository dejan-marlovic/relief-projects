import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { reviewLink, useReviewFocus, useReviewTarget } from "./CloseoutNavigation";
import { reviewRecords } from "./reviewRecords";
import { readable, stamp } from "./CloseoutViews";
import { ErrorState } from "../ReadState/ReadState";
import styles from "./ProjectCloseout.module.scss";

const groups = [
  ["documents", "CHECKLIST_", "Document checklist", "requirement", "Check applicability and link the exact evidence versions. Review any unavailable links."],
  ["follow-ups", "FOLLOW_UP_", "Follow-ups", "follow-up", "Review deadlines and owners. Complete finished work or explain who will handle outstanding actions."],
  ["risks", "RISK_", "Risks", "risk", "Reassess remaining risks and agree who will monitor them after handover. Close only when justified."],
  ["transactions", "FUNDING_", "Funding transactions", "transaction", "Compare approved funding with actual receipts. Check missing or partial transfers with the financier."],
  ["payments", "PAYMENT_", "Payment orders", "payment order", "Check the recipient, commitments and recorded payments. Document any historical limitations."]
];
const titles = {
  FUNDING_RELEASE_PENDING: "Funding release awaiting independent review",
  PAYMENT_RELEASE_PENDING: "Payment release awaiting independent review",
  FUNDING_PARTIAL_RELEASE: "Funding still outstanding after partial release",
  PAYMENT_PARTIAL_RELEASE: "Payment still outstanding after partial release",
  FUNDING_RELEASE_REVIEW_REQUIRED: "Review funding release amount and currency",
  PAYMENT_RELEASE_REVIEW_REQUIRED: "Review payment release amount and currency",
  FUNDING_NO_RECEIPTS: "Approved funding without recorded receipts",
  PAYMENT_COMPARISON_UNAVAILABLE: "Payment comparison unavailable",
  PAYMENT_RECIPIENT_UNAVAILABLE: "Payment recipient unavailable",
  RISK_OPEN: "Open risks",
  RISK_OVERDUE: "Overdue risk reviews",
  FOLLOW_UP_OPEN: "Open follow-ups",
  FOLLOW_UP_OVERDUE: "Overdue follow-ups"
};
const warningLabel = w => (titles[w.code] || readable(w.code)) + " (" + w.count + ")";

function AffectedRecords({ group, projectId, authFetch, noun }) {
  const [records, setRecords] = useState(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setRecords(null);
    reviewRecords(group, projectId, authFetch, controller.signal).then(rows => {
      if (!controller.signal.aborted) setRecords(rows);
    }).catch(() => { if (!controller.signal.aborted) setRecords(false); });
    return () => controller.abort();
  }, [group, projectId, authFetch, attempt]);
  if (records === null) return <p role="status">Loading affected records…</p>;
  if (!records?.length) return <div>Matching records may have changed or be unavailable. The warning still needs review.{" "}
    <button type="button" onClick={() => retry(n => n + 1)}>Retry records</button></div>;
  return <ul className={styles.affected}>{records.map(row => <li key={row.id}>
    <div><strong>{row.title}</strong>{row.name && <div>{row.name}</div>}
      {row.detail && <div>{row.detail}</div>}<div>{row.reason}</div></div>
    {row.unavailable ? <span>Unavailable in this project list</span> :
      <Link to={reviewLink("/" + group, projectId, row.id, row.page)} aria-label={"View " + noun + " · " + row.title}>View {noun} →</Link>}
  </li>)}</ul>;
}

function Group({ definition, warnings, coverage, projectId, authFetch, revision }) {
  const [group, , title, noun, guidance] = definition;
  const target = useReviewTarget();
  const focus = useReviewFocus();
  const returning = target?.record === group;
  const [open, setOpen] = useState(returning);
  const incomplete = coverage !== "COMPLETE";
  const status = warnings.length ? "Review required" : incomplete ? "Not fully assessed" : "Complete";
  return <details ref={returning ? focus : undefined} className={styles.group}
    onToggle={event => { if (event.target === event.currentTarget) setOpen(event.currentTarget.open); }}>
    <summary>
      <div><strong>{title}</strong>
        {warnings.length > 0 && <small>{warnings.map(warningLabel).join(" · ")}</small>}
      </div>
      <span data-tone={warnings.length ? "review" : incomplete ? "neutral" : "complete"}>{status}</span>
    </summary>
    <div className={styles.body}>
      <p>{guidance}</p>
      {incomplete && <p>Coverage is incomplete. Some records may be unavailable.</p>}
      {open && warnings.length > 0 && <AffectedRecords key={revision + JSON.stringify(warnings)} {...{ group, projectId, authFetch, noun }} />}
      {warnings.length > 0 && <details><summary>Warning details</summary>
        {warnings.map(w => <p key={w.code}>{w.message}</p>)}
      </details>}
      <Link to={reviewLink("/" + group, projectId)}>Open {title.toLowerCase()} →</Link>
    </div>
  </details>;
}

export default function CloseoutReview({ data, projectId, authFetch, revision, acceptanceAction }) {
  const value = data.readiness;
  if (!value) return <ErrorState>Observation unavailable.</ErrorState>;
  const coverage = value.coverage || {}, financial = coverage.financial || {};
  const checks = [coverage.checklist, coverage.followUps, coverage.risks, financial.status, financial.status];
  const warnings = value.warnings || [];
  const other = warnings.filter(w => !groups.some(([, prefix]) => w.code?.startsWith(prefix)));
  const required = data.issues?.find(i => i.code === "FINAL_REPORT_DECISION_REQUIRED");
  const recorded = ["ACCEPTED", "NOT_APPLICABLE"].includes(data.acceptance?.status);
  return <section aria-label="Closeout review">
    <p>Observed {stamp(value.observedAt)} · Complete means no warnings in the checks performed. Review and explain outstanding items before closing.</p>
    <div className={styles.groups}>
      <details className={styles.group}>
        <summary><strong>Final-report acceptance</strong><span data-tone={required ? "block" : recorded ? "complete" : "neutral"}>
          {required ? "Required before closure" : readable(data.acceptance?.status)}</span></summary>
        <div className={styles.body}><p>{required?.message || "Review the recorded decision and its supporting evidence in step 1."}</p>
          {required && acceptanceAction}</div>
      </details>
      {groups.map((definition, index) => <Group key={definition[0]} definition={definition} coverage={checks[index]}
        warnings={warnings.filter(w => w.code?.startsWith(definition[1]))} {...{ projectId, authFetch, revision }} />)}
    </div>
    {financial.status !== "COMPLETE" && <ErrorState>Financial coverage is partial or unavailable. Missing diagnostics do not mean there are no warnings.</ErrorState>}
    {other.map(w => <p key={w.code}><strong>{readable(w.code)} ({w.count})</strong> · {w.message}</p>)}
    <p>Financial coverage · {financial.recordsAssessed ?? "Unknown"} assessed / {financial.recordsConsidered ?? "Unknown"} considered</p>
    <p>Financial completion · <strong>Not assessed by this feature</strong><br />Storage and filing contents · Not checked</p>
  </section>;
}
