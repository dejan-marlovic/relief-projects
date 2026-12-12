import React, { useRef, useState } from "react";
import { FiCopy } from "react-icons/fi";
import ActionButton from "../../../../components/ActionButton/ActionButton";
import StepEditor from "../../../../components/StepEditor/StepEditor";
import SearchableSelect from "../../../../components/SearchableSelect/SearchableSelect";
import { useUnsavedChange } from "../../../../context/UnsavedChangesContext";
import { paymentAmountError, decimalUnits } from "../../../../utils/paymentFunding";
import { fundingCurrencyLabel } from "../../../../utils/transactionFunding";
import { transactionReference } from "../../../../utils/recordLabels";
import { appFetch } from "../../../../utils/appFetch";
import { BASE_URL } from "../../../../config/api";
import styles from "./PaymentOrderLines.module.scss";

export default function AllocationLinePreview({ order, transactions, organizations, costDetails, headers, disabled, onActiveChange, onSaved }) {
  const [open, setOpen] = useState(false);
  const [transactionId, setTransactionId] = useState(String(order?.transactionId || ""));
  const [organizationId, setOrganizationId] = useState("");
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsReload, setNeedsReload] = useState(false);
  const inFlight = useRef(false);
  useUnsavedChange(`allocation-preview-${order.id}`, open && !!rows?.length);
  const changeOpen = value => { setOpen(value); onActiveChange(value); };
  const close = () => {
    if (busy) return;
    if (rows?.length && !window.confirm("Discard the unsaved suggested lines? Previously saved lines will remain.")) return;
    setRows(null); setError(""); changeOpen(false);
  };
  async function request(url, options = {}) {
    const response = await appFetch(`${BASE_URL}${url}`, { headers, ...options });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.message || "Could not complete the request. Reload allocations before trying again.");
    return data;
  }
  const load = async () => {
    if (inFlight.current || !transactionId) return;
    if (rows?.length && !window.confirm("Replace the unsaved suggestions with current remaining allocations?")) return;
    inFlight.current = true; setBusy(true); setError(""); setRows(null);
    try {
      const data = await request(`/api/cost-allocations/transaction/${transactionId}/payment-line-suggestions`);
      if (!Array.isArray(data) || data.some(row => String(row.transactionId) !== transactionId || !row.costDetailId || paymentAmountError(row.amount))) throw new Error("Remaining allocation amounts are unavailable. No lines were filled.");
      setRows(data.map(row => ({ ...row, maximum: row.amount, memo: "", included: true })));
      setNeedsReload(false);
    } catch (e) { setError(e.message); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const save = async event => {
    event.preventDefault();
    if (inFlight.current || disabled || needsReload) return;
    const selected = rows?.filter(row => row.included) || [];
    if (!organizationId || !selected.length) { setError("Choose an organization and at least one cost line."); return; }
    if (selected.some(row => paymentAmountError(row.amount) || decimalUnits(row.amount) > decimalUnits(row.maximum))) { setError("Enter positive amounts no greater than the suggested remaining allocation."); return; }
    inFlight.current = true; setBusy(true); setError("");
    let saved = 0;
    try {
      for (const row of selected) {
        await request("/api/payment-order-lines", { method: "POST", body: JSON.stringify({ paymentOrderId: order.id, transactionId: Number(transactionId), organizationId: Number(organizationId), costDetailId: row.costDetailId, amount: String(row.amount), memo: row.memo || null }) });
        saved++;
        setRows(current => current.filter(item => item.costDetailId !== row.costDetailId));
      }
      setRows(null); changeOpen(false);
    } catch (e) {
      setNeedsReload(true);
      setError(`${saved} line(s) confirmed saved. ${e.message} Refresh saved lines and reload allocations before adding again; an interrupted request may already have saved.`);
    } finally {
      try { await onSaved(); } catch { setError("Refresh saved lines to check the latest result."); }
      inFlight.current = false; setBusy(false);
    }
  };
  if (!open) return <div data-action-group="section"><ActionButton className={styles.iconPillBtn} type="button" disabled={disabled} onClick={() => changeOpen(true)}><FiCopy aria-hidden="true" /> Fill from allocations</ActionButton></div>;
  const update = (index, patch) => setRows(current => current.map((row, i) => i === index ? { ...row, ...patch } : row));
  return <StepEditor title="Fill from transaction allocations" description="Prepare payment lines from allocations not already committed on any payment order. Adjust amounts for a partial payment and confirm the organization. This does not record money paid or add a payment recipient; check the recipient separately before submitting the order. Eligibility is checked again when saving." onClose={close} onSubmit={save} busy={busy || disabled} actions={<ActionButton className={styles.primaryInlineBtn} type="submit" disabled={busy || disabled || needsReload || !rows?.some(row => row.included) || !organizationId}>Add selected lines</ActionButton>}>
    <div className={styles.previewFields}>
      <label>Funding transaction<SearchableSelect className={styles.input} value={transactionId} onChange={event => { setTransactionId(event.target.value); setRows(null); setError(""); }} disabled={busy || !!rows?.length}><option value="">Select transaction…</option>{transactions.map(tx => <option key={tx.id} value={tx.id}>{transactionReference(tx, tx.id)}</option>)}</SearchableSelect></label>
      <label>Organization to be paid<SearchableSelect className={styles.input} value={organizationId} onChange={event => setOrganizationId(event.target.value)}><option value="">Select organization…</option>{organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}</SearchableSelect></label>
    </div>
    <p className={styles.previewNote}>Choose the organization this payment is intended for, which may differ from the funding organization. This does not record money paid; payment recipient details are checked separately.</p>
    {transactionId && <p className={styles.previewNote}>Amounts in {fundingCurrencyLabel(transactions.find(tx => String(tx.id) === transactionId)?.fundingCurrency)} · Current budget configuration, not verified historical denomination. Suggestions are uncommitted allocations, not cash received.</p>}
    <div data-action-group="section"><ActionButton className={styles.iconPillBtn} type="button" disabled={busy || !transactionId} onClick={load}>{rows ? "Reload allocations" : "Load remaining allocations"}</ActionButton></div>
    {error && <p className={styles.errorBanner} role="alert">{error}</p>}
    {rows?.length === 0 && <p>No remaining allocations are available for this transaction.</p>}
    {rows?.map((row, index) => {
      const name = costDetails.find(cd => String(cd.costDetailId) === String(row.costDetailId))?.costDescription || `Cost detail ${row.costDetailId}`;
      return <div className={styles.previewLine} key={row.costDetailId}>
        <label><input type="checkbox" checked={row.included} onChange={event => update(index, { included: event.target.checked })} /> {name}</label>
        <small>Allocated: {row.allocatedAmount} · Already committed: {row.committedAmount} · Suggested remaining: {row.maximum}</small>
        <label>Amount — {name}<input className={styles.input} type="number" step="any" min="0.000001" value={row.amount} disabled={!row.included} onChange={event => update(index, { amount: event.target.value })} /></label>
        <label>Memo — {name}<input className={styles.input} value={row.memo} disabled={!row.included} onChange={event => update(index, { memo: event.target.value })} /></label>
      </div>;
    })}
  </StepEditor>;
}
