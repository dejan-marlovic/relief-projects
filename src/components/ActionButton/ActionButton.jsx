import React, { forwardRef, useContext, useId } from "react";
import { OpenEditorState } from "../../context/OpenEditorState";
import { FiChevronRight, FiPlus, FiEdit3, FiTrash2, FiMinusCircle, FiSave, FiX, FiSend, FiCheckCircle, FiRotateCcw, FiRefreshCw, FiDownload, FiUpload, FiLink, FiClipboard, FiEye, FiSearch, FiLogOut, FiLogIn, FiSlash, FiPrinter, FiArrowLeft } from "react-icons/fi";
import RecordIcon from "../RecordIcon/RecordIcon";
import styles from "./ActionButton.module.scss";

function textOf(children) {
  return React.Children.toArray(children).map(child => {
    if (typeof child === "string" || typeof child === "number") return String(child);
    if (!React.isValidElement(child) || child.props["aria-hidden"]) return "";
    return textOf(child.props.children);
  }).join(" ").trim();
}
function hasIcon(children) {
  return React.Children.toArray(children).some(child => {
    if (typeof child === "string") return /[←→↑↓×✕✖✓✔]/.test(child);
    if (!React.isValidElement(child)) return false;
    const name = child.type?.displayName || child.type?.name || "";
    if (child.type === "svg" || child.type === RecordIcon || /^Fi[A-Z]/.test(name)) return true;
    if (name === "TravelActionIcon" && ["submit", "approve", "return", "withdraw-approval", "withdraw-review"].includes(child.props.action)) return true;
    return hasIcon(child.props.children);
  });
}
const actions = [
  [/^delete\b/i, FiTrash2, "danger"], [/^(remove|unlink)\b/i, FiMinusCircle, "danger"],
  [/^(void|reject|revoke)\b/i, FiSlash, "danger"],
  [/^(restore|reopen|undo|return|withdraw)\b/i, FiRotateCcw],
  [/^(approve|resolve|complete|mark completed|confirm)\b/i, FiCheckCircle],
  [/^close (risk|project)\b/i, FiCheckCircle],
  [/^(save|apply|update)\b/i, FiSave], [/^(cancel|close|discard|clear|reset|hide)\b/i, FiX],
  [/^(submit|send)\b/i, FiSend], [/^(new|create|add|register)\b/i, FiPlus],
  [/^(edit|correct|change|rename)\b/i, FiEdit3], [/^(download|export)\b/i, FiDownload],
  [/^upload\b/i, FiUpload], [/^(link|attach)\b/i, FiLink],
  [/^(retry|refresh|reload|recalculate)\b/i, FiRefreshCw],
  [/^(review|record|start)\b/i, FiClipboard], [/^(show|view|inspect|preview)\b/i, FiEye],
  [/^(search|filter)\b/i, FiSearch], [/^log\s*out\b/i, FiLogOut],
  [/^log\s*in\b/i, FiLogIn], [/^print\b/i, FiPrinter], [/^back\b/i, FiArrowLeft],
  [/^done editing\b/i, FiX], [/^assign\b/i, FiLink],
  [/^(select|check|i reviewed|i checked)\b/i, FiCheckCircle],
  [/^(use |load |replace draft)/i, FiRefreshCw],
  [/^(version history|latest history|report again)\b/i, FiClipboard],
  [/^find\b/i, FiSearch], [/^keep\b/i, FiSave],
];

// Keep native button semantics, refs, handlers and labels. Existing explicit icons win.
// Plain navigation choices and state labels deliberately receive no inferred action icon.
const ActionButton = forwardRef(function ActionButton({ children, className, iconOnly = false, editorBlocked = false, recordBlocked = false, ...props }, ref) {
  const { editors } = useContext(OpenEditorState);
  const hintId = useId();
  const blockedByEditor = editorBlocked === "registered" ? editors.length > 0 : !!editorBlocked;
  const hint = !props.disabled ? null : recordBlocked
    ? (editors.length ? "Close the open editor, then close the record before using this action. Save or discard unfinished changes first." : "Close the open record before using this action.")
    : blockedByEditor ? "Close the related form before using this action. Save or discard unfinished changes first." : null;
  const label = textOf(children) || props["aria-label"] || props.title || "";
  const selectionControl = ["tab", "option"].includes(props.role) || ["listbox", "dialog"].includes(props["aria-haspopup"]);
  const match = !iconOnly && !selectionControl && actions.find(([pattern]) => pattern.test(label));
  const Icon = match?.[1];
  const danger = match?.[2] === "danger";
  const textAction = Boolean(match && textOf(children));
  const createAction = !selectionControl && /^(new|create|register)\b/i.test(label);
  const exportAction = !selectionControl && /^export\b/i.test(label);
  const close = !iconOnly && !selectionControl && (/^close\b/i.test(label) && !/^close (risk|project)\b/i.test(label) || /^done editing\b/i.test(label));
  const button = <button {...props} ref={ref} title={hint ? [props.title, hint].filter(Boolean).join(" — ") : props.title} aria-describedby={[props["aria-describedby"], hint && hintId].filter(Boolean).join(" ") || undefined} className={[className, textAction && styles.standard, createAction && styles.create, exportAction && styles.export, danger && styles.danger, close && styles.close].filter(Boolean).join(" ") || undefined}>
    {Icon && !hasIcon(children) && <span className={styles.icon} aria-hidden="true"><Icon focusable="false" /></span>}{children}
  </button>;
  return hint ? <span className={styles.hintedAction}>{button}<span id={hintId} className={styles.hint}>{hint}</span></span> : button;
});
// Only for expanding a record in place. Keep the action name available to
// assistive technology and as a hover hint even when other editors block it.
export function RecordToggle({ expanded, children, ...props }) {
  return <ActionButton type="button" {...props} iconOnly className={styles.recordToggle}
    title={children} aria-expanded={expanded}>
    <FiChevronRight aria-hidden="true" focusable="false" />
    <span className={styles.toggleLabel}>{children}</span>
  </ActionButton>;
}

export default ActionButton;
