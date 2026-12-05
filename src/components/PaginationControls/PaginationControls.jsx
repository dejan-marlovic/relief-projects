import React from "react";
import ActionButton from "../ActionButton/ActionButton";
import styles from "./PaginationControls.module.scss";

export default function PaginationControls({ page, totalPages, totalElements, onPage, disabled = false, displayedPage = page, label = "page", countLabel = "entries", previousLabel = `Previous ${label}`, nextLabel = `Next ${label}`, latestLabel, showCount = true, className = "", editorBlocked }) {
  return <div data-action-group="section" className={`${styles.controls} ${className}`.trim()}>
    <ActionButton type="button" editorBlocked={editorBlocked} disabled={disabled || page <= 0} onClick={() => onPage(page - 1)}>{previousLabel}</ActionButton>
    <span>{showCount && <>{totalElements ?? "…"} {countLabel} · </>}Page {totalPages ? displayedPage + 1 : 0} of {totalPages ?? "…"}</span>
    <ActionButton type="button" editorBlocked={editorBlocked} disabled={disabled || totalPages == null || page + 1 >= totalPages} onClick={() => onPage(page + 1)}>{nextLabel}</ActionButton>
    {latestLabel && page > 0 && <ActionButton type="button" disabled={disabled} onClick={() => onPage(0)}>{latestLabel}</ActionButton>}
  </div>;
}
