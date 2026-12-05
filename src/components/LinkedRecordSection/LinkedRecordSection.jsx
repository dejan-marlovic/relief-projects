import React from "react";
import ReadState, { EmptyState, ErrorState } from "../ReadState/ReadState";

export default function LinkedRecordSection({ title, includeRemoved, onIncludeRemoved, state, error, children, pagination, ...props }) {
  return <section {...props} aria-label={title}>
    <h3>{title}</h3>
    <label><input type="checkbox" checked={includeRemoved} onChange={event => onIncludeRemoved(event.target.checked)} />Include removed associations</label>
    <ReadState state={state} />{error && <ErrorState>{error}</ErrorState>}
    {children}
    {state.data && !state.data.content.length && <EmptyState>No associations on this page.</EmptyState>}
    {pagination}
  </section>;
}
