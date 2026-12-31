import React from "react";
import SearchableSelect from "../SearchableSelect/SearchableSelect";
import styles from "./DocumentUploadFields.module.scss";

export const emptyMetadata = (category = "") => ({
  category: category === "UNCATEGORIZED" ? "" : category,
  status: "", documentDate: "", unknown: false, dateReason: ""
});

export function missingMetadata(value, categories) {
  const missing = [];
  if (!["DRAFT", "FINAL"].includes(value.status)) missing.push("status");
  if (!value.category || value.category === "UNCATEGORIZED" || !categories.some(c => c.id === value.category)) missing.push("category");
  if (value.unknown) {
    if (!value.dateReason.trim() || value.dateReason.length > 1000) missing.push("an explanation for the unknown date");
  } else {
    const date = value.documentDate;
    const valid = /^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date;
    if (!valid) missing.push("a valid document date or an explanation");
  }
  return missing;
}

export function appendMetadata(body, value) {
  body.append("category", value.category);
  body.append("status", value.status);
  if (value.unknown) body.append("documentDateUnknownReason", value.dateReason.trim());
  else body.append("documentDate", value.documentDate);
}

export default function DocumentUploadFields({ value, onChange, categories, disabled, replacement = false }) {
  const missing = missingMetadata(value, categories);
  const update = changes => onChange({ ...value, ...changes });
  const prefix = replacement ? "Replacement" : "Upload";
  return <div className={styles.fields}>
    <label>{prefix} status *<select required value={value.status} disabled={disabled} onChange={e => update({ status: e.target.value })}>
      <option value="">Select status</option><option value="DRAFT">Draft</option><option value="FINAL">Final</option>
    </select></label>
    <label>{prefix} category *<SearchableSelect required disabled={disabled || !categories.length} value={value.category} onChange={e => update({ category: e.target.value })}>
      <option value="">Select category</option>
      {categories.filter(c => c.id !== "UNCATEGORIZED").map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
    </SearchableSelect></label>
    <div>
      <label>{replacement ? "Replacement document date" : "Document date"}{!value.unknown && " *"}
        <input type="date" min="1000-01-01" max="9999-12-31" required={!value.unknown} disabled={disabled || value.unknown}
          value={value.unknown ? "" : value.documentDate} onChange={e => update({ documentDate: e.target.value })} />
      </label>
      <label className={styles.toggle}><input type="checkbox" checked={value.unknown} disabled={disabled} onChange={e => update({ unknown: e.target.checked })} />Document date unknown</label>
    </div>
    {value.unknown && <label className={styles.full}>Why is the document date unknown? *
      <textarea required disabled={disabled} rows={2} maxLength={1000} value={value.dateReason} onChange={e => update({ dateReason: e.target.value })} />
    </label>}
    <small className={styles.full}>Use the date on the document. Final describes this version and does not imply approval or signature.</small>
    {missing.length > 0 && <small className={styles.full} role="status">To enable upload, provide {missing.join(", ")}.</small>}
  </div>;
}
