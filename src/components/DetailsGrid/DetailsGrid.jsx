import React from "react";
import styles from "./DetailsGrid.module.scss";

export default function DetailsGrid({ children, className = "", ...props }) {
  return <dl {...props} className={`${styles.grid} ${className}`.trim()}>{children}</dl>;
}
