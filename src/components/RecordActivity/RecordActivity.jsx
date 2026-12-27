import { useReviewTarget, useReviewFocus } from "../ProjectCloseout/CloseoutNavigation";
import React, { useId } from "react";
import styles from "./RecordActivity.module.scss";

export default function RecordActivity({ recordId, recordLabel, title = "Details & activity", children, expanded, onExpandedChange, lazy = false }) {
  const target = useReviewTarget();
  const focusReview = useReviewFocus();
  const id = useId();
  const [visited, setVisited] = React.useState(false);
  const heading = <>{title} {recordLabel && <span>· {recordLabel}</span>}<span className="expanded-record-label" aria-hidden="true">Expanded</span></>;
  if (onExpandedChange) return (
    <div className={styles.activity} data-open-record={expanded ? "true" : undefined}>
      <button type="button" className={styles.toggle} aria-expanded={expanded} aria-controls={id} onClick={() => onExpandedChange(!expanded)}>{heading}</button>
      <div id={id} className={styles.content} hidden={!expanded}>{children}</div>
    </div>
  );
  return (
    <details ref={recordId && target?.record === String(recordId) ? focusReview : undefined} className={styles.activity} data-record-disclosure="true" onToggle={lazy ? event => {
      if (event.target === event.currentTarget && event.currentTarget.open) setVisited(true);
    } : undefined}>
      <summary>{heading}</summary>
      <div className={styles.content}>{(!lazy || visited) && children}</div>
    </details>
  );
}
