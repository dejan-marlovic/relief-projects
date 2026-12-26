import React, { useState } from "react";
import { exactAmount } from "../../utils/paymentFunding";
import styles from "./FinancialTimeline.module.scss";

export const financialAmount = (value, currency) => value == null ? "Unavailable" : [exactAmount(value), currency || "Currency unavailable"].join(" ");

export function recordedAmounts(totals, loading) {
  const currencyGroups = totals?.totalsByCurrency || [];
  const group = currencyGroups.length === 1 ? currencyGroups[0] : null;
  return key => {
    if (loading) return "Loading…";
    if (currencyGroups.length > 1) return "Multiple currencies";
    return financialAmount(group?.[key] ?? totals?.[key], group?.recordedLabel);
  };
}

export function FinancialTimeline({ children }) {
  return <div className={styles.timeline}>{children}</div>;
}

export function FinancialOverview({ metrics, label }) {
  return (
    <dl className={styles.overview} aria-label={label}>
      {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function FinancialStep({ initiallyOpen = false, number, title, summary, description, children }) {
  const [visited, setVisited] = useState(initiallyOpen);
  return (
    <details open={initiallyOpen || undefined} className={styles.step} onToggle={event => {
      if (event.target === event.currentTarget && event.currentTarget.open) setVisited(true);
    }}>
      <summary>
        <span className={styles.marker} aria-hidden="true">{number}</span>
        <strong>{title}</strong>
        <span className={styles.status}>{summary}</span>
        <span className={styles.description}>{description}</span>
      </summary>
      {/* Keep drafts and pagination mounted after the first visit. */}
      {visited && <div className={styles.body}>{children}</div>}
    </details>
  );
}
