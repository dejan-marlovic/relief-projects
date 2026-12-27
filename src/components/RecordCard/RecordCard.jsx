import React, { forwardRef, useId, useState } from "react";
import RecordListLabel from "../RecordListLabel/RecordListLabel";
import { RecordToggle } from "../ActionButton/ActionButton";
import RecordExcerpt from "./RecordExcerpt";

// All modes preserve the caller's semantic element, ref and layout.
const Frame = forwardRef(function Frame({
  as: Element = "article", variant = "card", type = "record", label, icon,
  viewing = false, toggle, children, ...props
}, ref) {
  const status = viewing && <span className="open-record-label">Viewing record</span>;
  return <Element ref={ref} data-record-card={variant === "row" ? undefined : "true"} data-record-item={variant === "card" ? "card" : undefined}
    data-open-record={viewing ? "true" : undefined} {...props}>
    {!toggle && status}
    {label && <RecordListLabel type={type} icon={icon} toggle={toggle} status={status}>{label}</RecordListLabel>}
    {children}
  </Element>;
});

// Keep the drag handle and summary mounted. Preserve drafts after first
// expansion unless the caller explicitly unmounts its editor on close.
const InlineCard = forwardRef(function InlineCard({
  name, summary, description, renderFooter, initiallyOpen = false, expanded,
  onExpandedChange, toggleLabel, hideToggle, children, ...props
}, ref) {
  const id = useId();
  const [localOpen, setLocalOpen] = useState(initiallyOpen);
  const open = expanded ?? localOpen;
  const [visited, setVisited] = useState(open);
  function toggleOpen() {
    if (expanded === undefined) setLocalOpen(!open);
    onExpandedChange?.(!open);
    setVisited(true);
  }
  const toggle = !hideToggle && <RecordToggle expanded={open} aria-controls={id} onClick={toggleOpen}>
    {toggleLabel || `${open ? "Collapse" : "Expand"} ${name}`}
  </RecordToggle>;

  return <Frame {...props} ref={ref} toggle={toggle} viewing={open}>
    {summary}
    {!open && <RecordExcerpt text={description} previewOnly />}
    <div data-record-body="" id={id} hidden={!open}>{(open || visited) && children}</div>
    {renderFooter?.(open)}
  </Frame>;
});

/**
 * static (default): always-visible content, including table detail panels.
 * expandable: independent or controlled disclosure within the same card.
 * workspace: RecordWorkspace owns selection, placement and focus restoration.
 * The caller supplies action permissions and save/discard guards.
 */
const RecordCard = forwardRef(function RecordCard({ mode = "static", ...props }, ref) {
  if (mode === "expandable") return <InlineCard ref={ref} {...props} />;
  if (mode === "workspace") {
    const { toggleLabel, toggleProps, viewing = false, ...frame } = props;
    const toggle = <RecordToggle {...toggleProps} expanded={viewing}>{toggleLabel}</RecordToggle>;
    return <Frame {...frame} ref={ref} variant={viewing ? "detail" : "card"} viewing={viewing} toggle={toggle} />;
  }
  return <Frame ref={ref} {...props} />;
});

// Reuses the platform's right-aligned, wrapping action layout without adding
// wrappers around buttons or changing their visual and keyboard order.
export function RecordCardActions({ as: Element = "div", placement = "section", children, ...props }) {
  return <Element data-action-group={placement} {...props}>{children}</Element>;
}
export default RecordCard;
