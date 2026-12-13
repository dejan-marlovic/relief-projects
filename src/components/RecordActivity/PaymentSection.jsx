import React, { useState } from "react";
import styles from "./PaymentSection.module.scss";

// Keep opened panels mounted so collapsing a section preserves drafts and pagination.
export default function PaymentSection({ number, title, description, context, children, className = "" }) {
  const [visited, setVisited] = useState(false);
  const marker = <span className={styles.marker} aria-hidden="true">{number}</span>;
  if (context) {
    return (
      <details className={styles.group + " " + className} data-record-disclosure="true"
        onToggle={event => {
          if (event.target === event.currentTarget && event.currentTarget.open) setVisited(true);
        }}>
        <summary className={styles.heading}>
          {marker}{title} <span className={styles.context}>· {context}</span>
          <span className="expanded-record-label" aria-hidden="true">Expanded</span>
          <span className={styles.description}>{description}</span>
        </summary>
        {visited && children}
      </details>
    );
  }
  return (
    <section className={styles.group} aria-label={title}>
      <h4 className={styles.heading}>{marker}{title}</h4>
      <p className={styles.description}>{description}</p>
      <div className={styles.body}>{children}</div>
    </section>
  );
}
