import React from "react";
import SearchableSelect from "../SearchableSelect/SearchableSelect";

export function documentVersionLabel(document) {
  return `${document.documentName || "Name unavailable"} · Version ${document.versionNumber ?? "unknown"} · #${document.id} · ${document.status || "Unknown status"}${typeof document.isCurrent === "boolean" ? document.isCurrent ? " · Current" : " · Historical" : ""}`;
}

// Callers own eligibility, project scope and saved selections. Never pick a replacement automatically.
export default function DocumentVersionSelect({ documents, children, getContext, ...props }) {
  return <SearchableSelect {...props} documentOptions>{children}{documents.map(document => <option key={document.id} value={document.id} data-file-name={document.documentName} data-mime-type={document.mimeType || document.contentType}>{documentVersionLabel(document)}{getContext ? ` · ${getContext(document)}` : ""}</option>)}</SearchableSelect>;
}
