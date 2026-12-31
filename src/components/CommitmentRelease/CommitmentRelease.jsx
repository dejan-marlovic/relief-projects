import React, { useEffect, useState } from "react";
import { BASE_URL } from "../../config/api";
import { safeReadJson } from "../../utils/http";
import { downloadDocument } from "../../utils/documentDownload";
import StepEditor from "../StepEditor/StepEditor";
import ActionButton from "../ActionButton/ActionButton";
import DocumentVersionSelect from "../DocumentVersionSelect/DocumentVersionSelect";
import AttentionNotice from "../AttentionNotice/AttentionNotice";
import styles from "./CommitmentRelease.module.scss";

const labels = { REQUEST: "Request release", APPROVE: "Approve release", REJECT: "Reject release", WITHDRAW: "Withdraw request" };
const confirmLabel = { REQUEST: "Submit release request", APPROVE: "Confirm approval", REJECT: "Confirm rejection", WITHDRAW: "Confirm withdrawal" };
const past = { REQUEST: "Requested", APPROVE: "Approved", REJECT: "Rejected", WITHDRAW: "Withdrawn" };

export function releaseLabel(balance) {
  if (!balance) return "";
  if (!balance.compatible) return "Release needs review";
  if (balance.pending) return "Awaiting independent review";
  if (balance.released === "0") return "Release history";
  return balance.remaining === "0" ? "Commitment released" : "Partially released";
}

export default function CommitmentRelease({ kind, id, authFetch, snapshot, blocked, onChanged }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null);
  const [docs, setDocs] = useState([]);
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState("");
  const url = BASE_URL + "/api/commitment-releases/" + kind + "/" + id;
  const funding = kind === "FUNDING";
  const name = funding ? "funding" : "payment";
  const balance = view?.balance || snapshot;
  const stale = Boolean(view && snapshot && (snapshot.revision > view.balance.revision ||
    (snapshot.revision === view.balance.revision && snapshot.remaining !== view.balance.remaining)));
  const locked = blocked || stale || busy;
  const request = view?.history?.[0];
  const requesting = edit?.action === "REQUEST";

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const { signal } = controller;
    setError("");
    setView(null);
    (async () => {
      const response = await authFetch(url, { signal, cache: "no-store" });
      const data = await safeReadJson(response);
      if (!response.ok || !data?.balance) throw new Error(data?.message || "Release information unavailable.");
      if (!signal.aborted) setView(data);
    })().catch(e => { if (!signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [authFetch, url, reload, open]);

  useEffect(() => {
    if (!requesting) return;
    const controller = new AbortController();
    const { signal } = controller;
    setDocs([]);
    (async () => {
      const response = await authFetch(BASE_URL + "/api/documents/project/" + view.projectId + "?currentOnly=true", { signal, cache: "no-store" });
      const data = await safeReadJson(response);
      if (!response.ok || !Array.isArray(data)) throw new Error("Could not load evidence.");
      if (!signal.aborted) setDocs(data.filter(d => d.isDeleted === false && String(d.projectId) === String(view.projectId)));
    })().catch(e => { if (!signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [authFetch, requesting, view?.projectId]);

  function start(action) {
    setError("");
    setNotice("");
    setEdit({ action, amount: "", reason: "", doc: "", confirmed: false });
  }
  async function submit(event) {
    event.preventDefault();
    if (locked || !edit.confirmed || !edit.reason.trim()) return;
    setBusy(true);
    setError("");
    try {
      const body = { action: edit.action, reason: edit.reason.trim(), revision: balance.revision };
      if (requesting) Object.assign(body, { amount: edit.amount, documentId: Number(edit.doc), currencyId: view.currencyId, expectedRemaining: balance.remaining });
      const response = await authFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await safeReadJson(response);
      if (!response.ok || !data?.balance) throw new Error(data?.message || "Could not confirm the decision. Reload and check history.");
      setView(data);
      setNotice(past[edit.action] + " · Decision recorded. Cash totals are unchanged.");
      setEdit(null);
      onChanged();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  const action = key => <ActionButton type="button" disabled={locked} onClick={() => start(key)}>{labels[key]}</ActionButton>;
  const update = changes => setEdit(previous => ({ ...previous, confirmed: false, ...changes }));
  const detail = releaseLabel(balance);
  return <section className={styles.panel}>
    <details open={open} onToggle={e => { if (e.target === e.currentTarget) { setOpen(e.target.open); if (!e.target.open && !edit) { setView(null); setNotice(""); } } }}>
      <summary onClick={e => { if (edit || busy) e.preventDefault(); }}>{funding ? "Funding" : "Payment"} commitment release {detail && " · " + detail}</summary>
      <p>Release all or part of the amount {funding ? "no longer expected from the financier" : "no longer owed under this order"}. An independent reviewer must approve it. This keeps the original approval, allocations and cash records unchanged.</p>
      {stale && <AttentionNotice>Release details changed. Close any open release editor and refresh the details before continuing.</AttentionNotice>}
      {notice && <p role="status">{notice}</p>}
      {error && <AttentionNotice role="alert">{error}</AttentionNotice>}
      {!edit && <ActionButton type="button" onClick={() => setReload(r => r + 1)}>Refresh release details</ActionButton>}
      {open && !view && !error && <p role="status">Loading release details…</p>}
      {view && <>
        <p>Original {name} commitment <strong>{view.original} {view.currency}</strong> · Gross {funding ? "received" : "paid"} {view.gross} · Released {balance.released} · Remaining <strong>{balance.remaining ?? "Unavailable"} {view.currency}</strong></p>
        {!balance.compatible && <AttentionNotice>Review the amount and currency against the release history before continuing.</AttentionNotice>}
        {balance.pending && <p><strong>{request.actorName} requested {request.amount} {view.currency}</strong> · {request.reason}<br />Evidence · {request.documentName} · Version {request.documentVersion} (#{request.documentId})</p>}
        {balance.pending && !view.canReview && <p>Approval requires a different authorized reviewer. Accounts linked to the requester’s employee cannot approve.</p>}
        {!edit && <div data-action-group="section">{view.canRequest && action("REQUEST")}{view.canReview && <>{action("APPROVE")}{action("REJECT")}</>}{view.canWithdraw && action("WITHDRAW")}</div>}
        {edit && <StepEditor className={styles.form} title={labels[edit.action]} description={"Review the " + name + " commitment for #" + id + ". Returns do not increase the amount available for release."}
          busy={busy} scrollKey={edit.action} onSubmit={submit} onClose={() => { setEdit(null); setError(""); }}
          actions={<ActionButton type="submit" disabled={locked || !edit.confirmed || !edit.reason.trim() || (requesting && (!edit.doc || !edit.amount))}>{confirmLabel[edit.action]}</ActionButton>}>
          {requesting && <>
            <label>Amount to release ({view.currency})<input type="number" required min={funding ? "0.001" : "0.000001"} step={funding ? "0.001" : "0.000001"} max={balance.remaining} value={edit.amount} onChange={e => update({ amount: e.target.value })} /></label>
            <label>Supporting evidence<DocumentVersionSelect documents={docs} value={edit.doc} onChange={e => update({ doc: e.target.value })}><option value="">Select an exact document version</option></DocumentVersionSelect></label>
            <small>Choose the written confirmation covering this release. A draft reconciliation alone does not establish a release.</small>
          </>}
          <label>Decision reason<textarea required maxLength={1000} value={edit.reason} onChange={e => update({ reason: e.target.value })} /></label>
          <label className={styles.confirmation}><input type="checkbox" checked={edit.confirmed} onChange={e => update({ confirmed: e.target.checked })} /> <span>I confirm this decision for {requesting ? edit.amount || "the entered amount in" : request.amount} {view.currency} and have reviewed the evidence and currency basis.</span></label>
        </StepEditor>}
        {view.history.length > 0 && <><h4>Release history</h4>{view.history.map(item => <article key={item.id}>
          <strong>{past[item.actionName]} · {item.amount} {item.currencyName}</strong> · {item.actorName} · {new Date(item.recordedAt).toLocaleString()}
          <p>{item.reason}</p>
          <small>At decision time · Original {item.originalAmount} · Gross {item.grossAmount} · Previously released {item.priorReleased} · Evidence #{item.documentId}</small>
          <ActionButton type="button" onClick={() => downloadDocument(item.documentId, authFetch).catch(() => setError("Evidence version unavailable."))}>Download {item.documentName} · Version {item.documentVersion}</ActionButton>
        </article>)}</>}
      </>}
    </details>
    {balance && <small>{balance.compatible ? "Remaining after approved releases and gross movements: " + balance.remaining : "Release balance needs review"}</small>}
  </section>;
}
