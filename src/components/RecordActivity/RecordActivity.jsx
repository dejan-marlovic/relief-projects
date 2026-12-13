import React, { useId } from "react";
import styles from "./RecordActivity.module.scss";

export default function RecordActivity({ recordLabel, children, expanded, onExpandedChange, lazy = false }) {
  const id = useId();
  const [visited, setVisited] = React.useState(false);
  const heading = <>Details &amp; activity {recordLabel && <span>· {recordLabel}</span>}<span className="expanded-record-label" aria-hidden="true">Expanded</span></>;
  if (onExpandedChange) return (
    <div className={styles.activity} data-open-record={expanded ? "true" : undefined}>
      <button type="button" className={styles.toggle} aria-expanded={expanded} aria-controls={id} onClick={() => onExpandedChange(!expanded)}>{heading}</button>
      <div id={id} className={styles.content} hidden={!expanded}>{children}</div>
    </div>
  );
  return (
    <details className={styles.activity} data-record-disclosure="true" onToggle={lazy ? event => {
      if (event.target === event.currentTarget && event.currentTarget.open) setVisited(true);
    } : undefined}>
      <summary>{heading}</summary>
      <div className={styles.content}>{(!lazy || visited) && children}</div>
    </details>
  );
}
