import React from "react";
import styles from "./HistoryComparison.module.scss";

export function HistoryChange({ label, before, after, hasBefore = true, afterLabel = "After" }) {
  return <div className={styles.change}>
    <strong className={styles.field}>{label}</strong>
    <div className={styles.values}>
      {hasBefore && <p className={styles.cell}><b className={styles.label}>Before: </b><span className={styles.value}>{before}</span></p>}
      <p className={styles.cell}><b className={styles.label}>{afterLabel}: </b><span className={styles.value}>{after}</span></p>
    </div>
  </div>;
}

export function HistorySnapshots({ before, after }) {
  return <div className={styles.snapshots}>
    <section className={styles.snapshot} aria-label="Before snapshot"><h5>Before</h5>{before}</section>
    <section className={styles.snapshot} aria-label="After snapshot"><h5>After</h5>{after}</section>
  </div>;
}
