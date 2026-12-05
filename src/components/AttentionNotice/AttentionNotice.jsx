import React from "react";
import styles from "./AttentionNotice.module.scss";

// Persistent workflow reminders, rather than dismissible guidance or save errors.
export default function AttentionNotice({ title = "Needs attention", children, as: Element = "div", className = "", role = Element === "li" ? undefined : "note", ...props }) {
  return <Element className={`${styles.notice} ${className}`.trim()} role={role} {...props}>
    {title && <strong className={styles.title}>{title}</strong>}
    <div className={styles.content}>{children}</div>
  </Element>;
}
