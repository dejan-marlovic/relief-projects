import React from "react";
import styles from "./DecisionPanel.module.scss";

// A presentation shell only: each workflow retains its own decision and evidence semantics.
export default function DecisionPanel({ title, attribution, children, className = "", ...props }) {
  return <section {...props} className={`${styles.panel} ${className}`.trim()}>
    <h4>{title}</h4>
    {attribution && <div className={styles.attribution}>{attribution}</div>}
    {children}
  </section>;
}
