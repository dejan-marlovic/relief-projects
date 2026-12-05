import React from "react";
import RecordReference, { isRecordReference } from "../RecordReference/RecordReference";
import styles from "./RecordedDetails.module.scss";

const fieldLabel = key => {
  const text = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

// Render only the supplied snapshot; never resolve old values from live records.
export default function RecordedDetails({ value }) {
  if (value == null) return <span>Not set</span>;
  if (typeof value !== "object") return <span>{String(value)}</span>;
  if (Array.isArray(value)) return value.length ? <ul className={styles.items}>{value.map((row, i) => <li key={i}><RecordedDetails value={row} /></li>)}</ul> : <span>None</span>;
  return <dl className={styles.details}>{Object.entries(value).filter(([key]) => key !== "version").map(([key, item]) =>
    <div className={styles.field} key={key} data-recorded-group={item != null && typeof item === "object" ? "true" : undefined}>
      <dt>{fieldLabel(key)}</dt>
      <dd>{isRecordReference(key) && (item == null || typeof item !== "object") ? <RecordReference field={key} value={item} record={value} /> : <RecordedDetails value={item} />}</dd>
    </div>
  )}</dl>;
}
