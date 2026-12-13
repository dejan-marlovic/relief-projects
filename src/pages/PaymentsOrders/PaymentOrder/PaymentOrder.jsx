import PaymentSection from "../../../components/RecordActivity/PaymentSection";
import ActionButton from "../../../components/ActionButton/ActionButton";
import RecordIcon from "../../../components/RecordIcon/RecordIcon";
import { namedReference, transactionReference } from "../../../utils/recordLabels";
import { FinancialReviewAttribution } from "../../../components/ReviewAttribution/ReviewAttribution";
import SearchableSelect from "../../../components/SearchableSelect/SearchableSelect";
import useScrollToEditor from "../../../hooks/useScrollToEditor";
import RecordActivity from "../../../components/RecordActivity/RecordActivity";
import PaymentOrderFinalEvidence from "../../../components/PaymentOrderFinalEvidence/PaymentOrderFinalEvidence";
import OutgoingPayments from "../../../components/OutgoingPayments/OutgoingPayments";
import PaymentAmount from "../../../components/PaymentAmount/PaymentAmount";
import React from "react";
import styles from "./PaymentOrder.module.scss";
import RecordHistory from "../../../components/RecordHistory/RecordHistory";
import FinancialDocuments from "../../../components/FinancialDocuments/FinancialDocuments";
import {
  FiEdit,
  FiTrash2,
  FiSave,
  FiX,
  FiChevronDown,
  FiChevronUp,
  FiSend,
  FiCheck,
  FiCornerUpLeft,
} from "react-icons/fi";

const Cell = ({ children, className }) => (
  <div className={`${styles.cell} ${className || ""}`}>{children}</div>
);

// Format for <input type="datetime-local">
function toDateTimeLocal(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}`
  );
}

const PaymentOrder = ({
  compact = false,
  saving = false,
  editingLocked = false,
  po,
  isEditing = false,
  editedValues,
  onEdit,
  onChange,
  onSave,
  onCancel,
  onDelete,
  transactions = [],
  visibleCols = [],
  isEven = false,
  fieldErrors = {},
  rowRef = null,

  // lines expansion
  expanded = false,
  onToggleLines,

  // optional: lock UI (disable edit/delete if locked)
  locked = false,
  isSelected = false,
  onSelectChange,
  selectionDisabled = false,
  canEdit = false,
  canDelete = false,
  canSubmitLifecycle = false,
  onSubmitLifecycle,
  isSubmittingLifecycle = false,
  canReviewLifecycle = false,
  onApproveLifecycle,
  onReturnLifecycle,
  isReviewingLifecycle = false,
  historyRefreshKey = 0,
  onPaymentChanged,
}) => {
  const ev = editedValues || {};
  const isCreate = (po?.id ?? "") === "new";
  const editorRef = useScrollToEditor(isEditing && !isCreate, rowRef, isEditing, "Payment order editor");
  const autoSave = isEditing && !isCreate && !compact;

  const submit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onSave();
  };

  // ==== error helpers ====
  const getFieldError = (name) => fieldErrors?.[name];
  const hasError = (name) => Boolean(getFieldError(name));
  const inputClass = (name) =>
    `${styles.input} ${hasError(name) ? styles.inputError : ""}`;

  const FieldError = ({ name }) =>
    hasError(name) ? (
      <div className={styles.fieldError}>{getFieldError(name)}</div>
    ) : null;

  const inputText = (field) => (
    <>
      <input
        aria-label={field === "paymentOrderDescription" ? "Description" : field === "pinCode" ? "PIN code" : "Message"}
        type="text"
        value={ev[field] ?? po[field] ?? ""}
        onChange={(e) => onChange(field, e.target.value)}
        onBlur={autoSave ? submit : undefined}
        className={inputClass(field)}
        disabled={locked || saving}
      />
      <FieldError name={field} />
    </>
  );

  const selectTransaction = (
    <>
      <SearchableSelect
        aria-label="Transaction"
        value={ev.transactionId ?? po.transactionId ?? ""}
        onChange={(e) =>
          onChange(
            "transactionId",
            e.target.value ? Number(e.target.value) : null,
          )
        }
        onBlur={autoSave ? submit : undefined}
        className={inputClass("transactionId")}
        disabled={locked || saving}
      >
        <option value="">(none)</option>
        {transactions.map((t) => (
          <option key={t.id} value={t.id}>{transactionReference(t)}</option>
        ))}
      </SearchableSelect>
      <FieldError name="transactionId" />
    </>
  );

  const inputDate = (
    <>
      <input
        aria-label="Payment order date"
        type="datetime-local"
        value={toDateTimeLocal(ev.paymentOrderDate ?? po.paymentOrderDate)}
        onChange={(e) =>
          onChange(
            "paymentOrderDate",
            e.target.value ? new Date(e.target.value).toISOString() : "",
          )
        }
        onBlur={autoSave ? submit : undefined}
        className={inputClass("paymentOrderDate")}
        disabled={locked || saving}
      />
      <FieldError name="paymentOrderDate" />
    </>
  );

  const hc = (i) => (!compact && !visibleCols[i] ? styles.hiddenCol : "");

  // amount is computed by backend, display only

  // PO ID label (read-only)
  const poIdLabel = isCreate ? "(new)" : po?.id != null ? `PO#${po.id}` : "-";
  const poIdWithLock =
    !isCreate && locked ? `${poIdLabel} (Booked)` : poIdLabel;
  const lifecycleStatus = po?.lifecycleStatus || "DRAFT";
  const showSubmitLifecycle =
    !isCreate &&
    !locked &&
    canSubmitLifecycle &&
    ["DRAFT", "RETURNED"].includes(lifecycleStatus);
  const showReviewLifecycle =
    !isCreate &&
    !locked &&
    canReviewLifecycle &&
    lifecycleStatus === "SUBMITTED";

  const lockedTitle =
    "Booked (final signature) — this payment order is read-only. Undo/remove the Booked signature to edit.";

  return (
    <>
    <div
      data-mobile-tile={`Payment order ${poIdLabel}`} ref={editorRef}
      className={`${styles.row} ${styles.gridRow} ${
        isEven ? styles.zebraEven : ""
      } ${styles.hoverable}`}
      title={locked ? lockedTitle : undefined}
      style={locked ? { opacity: 0.92 } : undefined}
    >
      <FinancialReviewAttribution entityType="PAYMENT_ORDER" entityId={po.id} status={lifecycleStatus} refreshKey={historyRefreshKey} />
      {/* 0: Actions (sticky left) */}
      <Cell className={`${styles.stickyCol} ${styles.actionsCol} ${hc(0)}`}>
        {isEditing ? (
          <div data-action-group="inline" data-financial-row-actions="true" className={styles.actions}>
            <ActionButton
              type="button"
              className={styles.iconCircleBtn}
              onClick={submit}
              title={locked ? lockedTitle : "Save"}
              aria-label="Save"
              disabled={locked || saving}
            >
              <FiSave />{compact && <span>Save</span>}
            </ActionButton>

            <ActionButton
              type="button"
              className={styles.dangerIconBtn}
              onClick={onCancel}
              title="Cancel"
              disabled={saving}
              aria-label="Cancel"
            >
              <FiX />{compact && <span>Cancel</span>}
            </ActionButton>
          </div>
        ) : (
          <div data-action-group="inline" data-financial-row-actions="true" className={styles.actions}>
            {!isCreate && (
              <input
                type="checkbox"
                checked={isSelected}
                /*
                 * Locked payment orders remain selectable because selection is
                 * used for Excel export. Editing and deleting are still blocked.
                 */
                disabled={selectionDisabled || saving || editingLocked}
                onChange={(e) => {
                  e.stopPropagation();
                  onSelectChange?.(po.id, e.target.checked);
                }}
                onClick={(e) => e.stopPropagation()}
                title={
                  locked
                    ? "Select this locked payment order for export or bulk-delete review"
                    : "Select payment order"
                }
                aria-label={`Select payment order ${po.id}`}
                className={styles.rowCheckbox}
              />
            )}
            {canEdit && (
              <ActionButton editorBlocked={Boolean(editingLocked)}
                type="button"
                className={styles.iconCircleBtn}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onEdit();
                }}
                title={locked ? lockedTitle : "Edit"}
                aria-label="Edit"
                disabled={locked || saving || editingLocked}
              >
                <FiEdit />{compact && <span>Edit</span>}
              </ActionButton>
            )}

            {showSubmitLifecycle && (
              <ActionButton editorBlocked={Boolean(editingLocked)}
                type="button"
                className={`${styles.iconCircleBtn} ${styles.submitBtn}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSubmitLifecycle?.();
                }}
                disabled={isSubmittingLifecycle || saving || editingLocked}
                title="Submit for approval"
                aria-label={`Submit payment order ${po.id} for approval`}
              >
                <FiSend />{compact && <span>Submit</span>}
              </ActionButton>
            )}

            {showReviewLifecycle && (
              <>
                <ActionButton editorBlocked={Boolean(editingLocked)}
                  type="button"
                  className={`${styles.iconCircleBtn} ${styles.approveBtn}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onApproveLifecycle?.();
                  }}
                  disabled={isReviewingLifecycle || saving || editingLocked}
                  title="Review payment order approval"
                  aria-label={`Review payment order ${po.id} approval`}
                >
                  <FiCheck />{compact && <span>Review approval</span>}
                </ActionButton>
                <ActionButton editorBlocked={Boolean(editingLocked)}
                  type="button"
                  className={`${styles.iconCircleBtn} ${styles.returnBtn}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onReturnLifecycle?.();
                  }}
                  disabled={isReviewingLifecycle || saving || editingLocked}
                  title="Return payment order"
                  aria-label={`Return payment order ${po.id}`}
                >
                  <FiCornerUpLeft />{compact && <span>Return</span>}
                </ActionButton>
              </>
            )}

            {!isCreate && (
              <ActionButton editorBlocked={Boolean(editingLocked)}
                type="button"
                className={styles.iconCircleBtn}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleLines?.();
                }}
                disabled={saving || editingLocked}
                title={expanded ? "Hide lines" : "Show lines"}
                aria-label={expanded ? "Hide lines" : "Show lines"}
              >
                {expanded ? <FiChevronUp /> : <FiChevronDown />}{compact && <span>Lines</span>}
              </ActionButton>
            )}

            {!isCreate && canDelete && (
              <ActionButton editorBlocked={Boolean(editingLocked)}
                type="button"
                className={`${styles.actionBtn} ${styles.actionBtnDanger} ${styles.iconOnlyBtn}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onDelete(po.id);
                }}
                title={locked ? lockedTitle : "Delete"}
                aria-label="Delete payment order"
                disabled={locked || saving || editingLocked}
              >
                <FiTrash2 />{compact && <span>Delete</span>}
              </ActionButton>
            )}
          </div>
        )}
      </Cell>

      {/* 1: PO ID (read-only) */}
      <Cell className={hc(1)}>
        {compact && <span className={styles.fieldLabel}>Payment order</span>}
        <div className={styles.poIdentity}>
          <span><RecordIcon type="payment" />{poIdWithLock}</span>
          {!isCreate && (
            <span
              className={`${styles.statusBadge} ${styles[`status${lifecycleStatus}`] || ""}`}
              aria-label={`Payment order lifecycle status: ${lifecycleStatus}`}
            >
              {lifecycleStatus}
            </span>
          )}
        </div>
      </Cell>

      {/* 2: Transaction */}
      <Cell className={hc(2)}>
        {compact && <span className={styles.fieldLabel}>Transaction</span>}
        {isEditing ? selectTransaction : (po.transactionId == null ? "-" : transactionReference(transactions.find(t => String(t.id) === String(po.transactionId)), po.transactionId))}
      </Cell>

      {/* 3: Date */}
      <Cell className={hc(3)}>
        {compact && <span className={styles.fieldLabel}>Date</span>}
        {isEditing
          ? inputDate
          : po.paymentOrderDate
            ? new Date(po.paymentOrderDate).toLocaleString()
            : "-"}
      </Cell>

      {/* 4: Description */}
      <Cell className={hc(4)}>
        {compact && <span className={styles.fieldLabel}>Description</span>}
        {isEditing
          ? inputText("paymentOrderDescription")
          : (po.paymentOrderDescription ?? "-")}
      </Cell>

      {/* 5: Amount (computed, not editable) */}
      <Cell className={hc(5)}>
        {compact && <span className={styles.fieldLabel}>Amount</span>}<PaymentAmount record={po} /></Cell>

      {/* 6: Message */}
      <Cell className={hc(6)}>
        {compact && <span className={styles.fieldLabel}>Message</span>}
        {isEditing ? inputText("message") : (po.message ?? "-")}
      </Cell>

      {/* 7: Pin Code */}
      <Cell className={hc(7)}>
        {compact && <span className={styles.fieldLabel}>PIN code</span>}
        {isEditing ? inputText("pinCode") : (po.pinCode ?? "-")}
      </Cell>
    </div>
      {Boolean(po.id) && <RecordActivity recordLabel={namedReference("Payment order", po.id, po.paymentOrderDescription)}>
        <PaymentSection number={1} title="Payment order"
          description="Check the intended recipient and amount in the order report. Approval authorizes payment. The outgoing payments below show what was paid.">
          <p><a href={`/payment-orders/${po.id}/report`} target="_blank" rel="noopener noreferrer">View / print payment-order report</a></p>
        </PaymentSection>
        <OutgoingPayments recordName={po.paymentOrderDescription} paymentOrderId={po.id} refreshKey={`${historyRefreshKey}:${lifecycleStatus}`} editingLocked={isEditing || saving || editingLocked} onChanged={onPaymentChanged} />
        <PaymentSection number={4} title="Supporting evidence and history"
          description="Review documents for the order, evidence added after approval and the history of decisions and corrections.">
          <FinancialDocuments recordName={po.paymentOrderDescription} entityType="PAYMENT_ORDER" entityId={po.id} lifecycleStatus={lifecycleStatus} locked={locked} refreshKey={historyRefreshKey} editingLocked={isEditing || saving || editingLocked} />
          <PaymentOrderFinalEvidence paymentOrderId={po.id} refreshKey={`${historyRefreshKey}:${lifecycleStatus}`} editingLocked={isEditing || saving || editingLocked} />
          <RecordHistory recordName={po.paymentOrderDescription} entityType="PAYMENT_ORDER" entityId={po.id} lifecycleStatus={lifecycleStatus} refreshKey={historyRefreshKey} />
        </PaymentSection>
      </RecordActivity>}
    </>
  );
};

export default PaymentOrder;
