import DetailsGrid from "../DetailsGrid/DetailsGrid";
import React from "react";
import AuditFieldChanges, { formatFieldValue } from "../AuditFieldChanges/AuditFieldChanges";
import styles from "../LineAuditDetails/LineAuditDetails.module.scss";

export default function SignatureAuditDetails({ event }) {
  const context = event.signatureContext;
  const moved = event.previousParentPaymentOrderId != null && event.parentPaymentOrderId != null &&
    String(event.previousParentPaymentOrderId) !== String(event.parentPaymentOrderId);
  return <div className={styles.details}>
    <p>{moved ? `Moved from payment order #${event.previousParentPaymentOrderId} (name not recorded) to #${event.parentPaymentOrderId} (name not recorded)`
      : event.parentPaymentOrderId != null ? `Payment order #${event.parentPaymentOrderId} (name not recorded)` : "Payment order not recorded"}</p>
    {!context ? <p>No signature context recorded.</p> : context.version !== 1 ? <p>Signature context uses an unsupported format.</p> :
      <DetailsGrid className={styles.context} aria-label="Signature context">
        {[["Signature status", context.signatureStatus, "REFERENCE"], ["Named signer", context.employee, "REFERENCE"],
          ["Signature date", context.signatureDate, "LOCAL_DATETIME"]].map(([label, value, type]) =>
          <div key={label}><dt>{label}</dt><dd>{formatFieldValue(value, type)}</dd></div>)}
      </DetailsGrid>}
    {event.action === "UPDATE" && <div className={styles.changes}><AuditFieldChanges event={event} /></div>}
  </div>;
}
