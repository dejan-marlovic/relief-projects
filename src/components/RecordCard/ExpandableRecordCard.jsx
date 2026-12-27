import React, { forwardRef, useId, useState } from "react";
import RecordExcerpt from "./RecordExcerpt";
import RecordCard from "./RecordCard";
import { RecordToggle } from "../ActionButton/ActionButton";

// Keep the summary and drag handle mounted. Once opened, retain local
// attachment drafts and history pagination across subsequent collapses.
const ExpandableRecordCard = forwardRef(function ExpandableRecordCard({
  name, summary, description, renderFooter, initiallyOpen = false, children, ...props
}, ref) {
  const id = useId();
  const [open, setOpen] = useState(initiallyOpen);
  const [visited, setVisited] = useState(initiallyOpen);
  const toggle = <RecordToggle expanded={open} aria-controls={id} onClick={() => {
    setVisited(true);
    setOpen(value => !value);
  }}>{`${open ? "Collapse" : "Expand"} ${name}`}</RecordToggle>;

  return <RecordCard {...props} ref={ref} toggle={toggle} viewing={open}>
    {summary}
    {!open && <RecordExcerpt text={description} previewOnly />}
    <div data-record-body="" id={id} hidden={!open}>{visited && children}</div>
    {renderFooter?.(open)}
  </RecordCard>;
});

export default ExpandableRecordCard;
