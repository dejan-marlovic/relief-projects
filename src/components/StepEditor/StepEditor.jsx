import React, { useId } from "react";
import ActionButton from "../ActionButton/ActionButton";
import ScrollToForm from "../ScrollToForm/ScrollToForm";
import styles from "./StepEditor.module.scss";

// Workflow-specific fields, validation, permissions and save handlers stay with callers.
export default function StepEditor({ title, heading, description, children, actions, footer, onClose, busy = false, autosave, saveMode, nativeFormRef, className = "", ...props }) {
  const descriptionId = useId();
  const titleId = useId();
  const header = <header className={styles.header}><div id={titleId}>{heading || <h3>{title}</h3>}</div>{description && <p id={descriptionId}>{description}</p>}<small>{(autosave || saveMode === "automatic") ? "Changes save automatically. Closing keeps saved changes." : "Use the action below to save this change. Closing does not perform it."}</small></header>;
  // Editors with their own focus and autosave lifecycle keep ownership of that lifecycle.
  const Form = nativeFormRef ? "form" : ScrollToForm;
  return <Form {...props} aria-label={props["aria-label"] || (typeof title === "string" ? title : undefined)} aria-labelledby={props["aria-labelledby"] || (!props["aria-label"] && typeof title !== "string" ? titleId : undefined)} aria-describedby={[props["aria-describedby"], description && descriptionId].filter(Boolean).join(" ") || undefined}
    className={`${styles.editor} ${className}`.trim()} {...(nativeFormRef ? { ref: nativeFormRef } : { autosave, header })}>
    {nativeFormRef && header}
    <fieldset className={styles.fields} disabled={busy}>
      {children}
      <footer className={styles.actions} data-action-group="section">
        {footer || actions}
        {onClose && <ActionButton type="button" onClick={onClose}>Close editor</ActionButton>}
      </footer>
    </fieldset>
  </Form>;
}
