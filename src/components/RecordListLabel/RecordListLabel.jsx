import React from "react";
import RecordIcon from "../RecordIcon/RecordIcon";
import styles from "./RecordListLabel.module.scss";

// Describes the item type, never its approval, completion or save state.
export default function RecordListLabel({ type = "record", icon, toggle, status, children }) {
  const label = <span className={styles.label}>{icon ?? <RecordIcon type={type} />}{children}</span>;
  return toggle ? <div className={styles.row}>{label}{status}{toggle}</div> : label;
}
