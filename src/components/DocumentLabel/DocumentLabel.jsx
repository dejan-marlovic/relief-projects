import React from "react";
import FileTypeIcon from "../FileTypeIcon/FileTypeIcon";
import styles from "./DocumentLabel.module.scss";

// Decorative file identity, separate from link state, approval and download actions.
export default function DocumentLabel({ children, fileName, mimeType }) {
  const name = fileName ?? React.Children.toArray(children).find(child => typeof child === "string");
  return <span className={styles.document}>
    <FileTypeIcon fileName={name} mimeType={mimeType} />
    <span className={styles.name}>{children}</span>
  </span>;
}
