import CommitmentRelease from "../CommitmentRelease/CommitmentRelease";
import FundingTimeline from "../RecordActivity/FundingTimeline";
import PaginationControls from "../PaginationControls/PaginationControls";
import DocumentVersionSelect from "../DocumentVersionSelect/DocumentVersionSelect";
import DetailsGrid from "../DetailsGrid/DetailsGrid";
import AttentionNotice from "../AttentionNotice/AttentionNotice";
import { LoadingState, ErrorState, EmptyState } from "../ReadState/ReadState";
import RecordExcerpt from "../RecordCard/RecordExcerpt";
import AttachmentItem from "../AttachmentItem/AttachmentItem";
import RecordCard, { RecordCardActions } from "../RecordCard/RecordCard";
import GuidanceNote from "../GuidanceNote/GuidanceNote";
import ActionButton from "../ActionButton/ActionButton";
import RecordIcon from "../../components/RecordIcon/RecordIcon";
import useScrollToEditor from "../../hooks/useScrollToEditor";
import DocumentLabel from "../DocumentLabel/DocumentLabel";
import useRefreshLoading from "../../hooks/useRefreshLoading";
import useAutomaticRead from "../../hooks/useAutomaticRead";
import StepEditor from "../StepEditor/StepEditor";
import React, { useEffect, useMemo, useRef, useState } from "react";
import FundingReturns from "../FundingReturns/FundingReturns";
import FundingReturnSummary from "../FundingReturns/FundingReturnSummary";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { BASE_URL } from "../../config/api";
import { createAuthFetch, safeReadJson } from "../../utils/http";
import { downloadDocument } from "../../utils/documentDownload";
import { receiptAmountError, receiptCommandStore, receiptCurrency, receiptMoney, receiptStatus, stockholmToday } from "../../utils/fundingReceipts";
import styles from "./FundingReceipts.module.scss";

const stamp = value => value ? new Date(value).toLocaleString() : "Unknown";
const actor = value => value?.username || (value?.userId ? `User #${value.userId} · Name unavailable` : "Unknown");

export function ReceiptsPanel({ transactionId, projectId, refreshKey, editingLocked, onChanged, transaction, financier, budget, assignments, children }) {
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  const { user } = useAuth();
  const store = useMemo(() => receiptCommandStore(user?.id ?? user?.username ?? "current", transactionId), [user?.id, user?.username, transactionId]);
  const [pending, setPending] = useState(() => store.read());
  const [data, setData] = useState(null);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading, initialLoading] = useRefreshLoading(true, transactionId);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [documentError, setDocumentError] = useState("");
  const [historical, setHistorical] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const [related, setRelated] = useState(null);
  const [relatedOpenSequence, setRelatedOpenSequence] = useState(0);
  const relatedRef = useScrollToEditor(related ? relatedOpenSequence + 1 : false);
  const alive = useRef(true);
  const submitting = useRef(false);
  const refresh = () => setRevision(value => value + 1);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useAutomaticRead(React.useCallback(async (controller, background) => {
    if (!background) { setLoading(true); setLoadError(""); }
    try {
      const response = await authFetch(`${BASE_URL}/api/transactions/${transactionId}/funding-receipts?page=${page}&size=20`, { signal: controller.signal, cache: "no-store" });
      const result = await safeReadJson(response);
      if (!response.ok || !Array.isArray(result?.content) || !result.summary || !result.eligibility) throw new Error(result?.message || "Could not load funding receipts.");
      if (!controller.signal.aborted) { setData(result); setLoadError(""); }
    } catch (err) { if (!controller.signal.aborted) { setData(null); setLoadError(err.message); } }
    finally { if (!background && !controller.signal.aborted) setLoading(false); }
  }, [authFetch, transactionId, page, revision, refreshKey, setLoading]), loading || busy || !!form || !!pending || !!related || !!downloading);

  const formKind = form?.kind;
  useEffect(() => {
    const controller = new AbortController();
    setDocuments([]); setDocumentError("");
    if (!["create", "correct", "add"].includes(formKind) || !projectId) return undefined;
    (async () => {
      try {
        const response = await authFetch(`${BASE_URL}/api/documents/project/${projectId}${historical ? "" : "?currentOnly=true"}`, { signal: controller.signal, cache: "no-store" });
        const result = await safeReadJson(response);
        if (!response.ok || !Array.isArray(result)) throw new Error(result?.message || "Could not load project documents.");
        if (!controller.signal.aborted) setDocuments(result.filter(doc => doc.isDeleted === false && String(doc.projectId) === String(projectId)));
      } catch (err) { if (!controller.signal.aborted) setDocumentError(err.message); }
    })();
    return () => controller.abort();
  }, [authFetch, projectId, formKind, historical, revision]); // Form values must not refetch the picker.

  const eligibility = data?.eligibility || {};
  const currency = data?.summary?.currentFundingCurrency?.currency;
  const can = kind => !editingLocked && !loading && !loadError && Boolean(eligibility[kind === "create" ? "canCreate" : kind === "correct" ? "canCorrect" : kind === "void" ? "canVoid" : "canManageEvidence"]);
  const open = (kind, receipt = null, document = null) => {
    if (["correct", "void"].includes(kind) && receipt?.returns?.blocksSourceChanges) return;
    setError(""); setHistorical(false);
    setForm({ kind, receipt, document, currency, confirmRequired: eligibility.requiresDenominationConfirmation, amount: kind === "correct" ? receipt.amount : "", receivedDate: kind === "correct" ? receipt.receivedDate : stockholmToday(), externalReference: kind === "correct" ? receipt.externalReference || "" : "", note: kind === "correct" ? receipt.note || "" : "", reason: "", documentIds: [], documentId: "", confirmation: false });
  };
  const change = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const send = async command => {
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setError("");
    try {
      // Persist before sending; without storage, do not risk an unrecoverable retry.
      store.save(command); setPending(command);
      const response = await authFetch(`${BASE_URL}${command.path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: command.body });
      const result = await safeReadJson(response);
      if (!response.ok) {
        const detail = [result?.message, ...Object.values(result?.fieldErrors || {})].filter(Boolean);
        if (response.status >= 400 && response.status < 500 && response.status !== 408) {
          store.clear(); if (alive.current) { setPending(null); setForm(command.form); }
        }
        throw new Error([...new Set(detail)].join(" ") || "The request could not be confirmed. Retry the same request to check its outcome.");
      }
      if (!result?.id && !result?.receipt?.id) throw new Error("The server response was incomplete. Retry the same request to confirm the outcome.");
      store.clear();
      if (alive.current) { setPending(null); setForm(null); setPage(0); }
    } catch (err) { if (alive.current) setError(err.message); }
    finally {
      submitting.current = false;
      if (alive.current) { setBusy(false); refresh(); onChanged?.(); }
    }
  };
  const submit = event => {
    event.preventDefault();
    if (!form || pending || !can(form.kind)) return;
    if (["correct", "void"].includes(form.kind) && data?.content.find(row => row.id === form.receipt.id)?.returns?.blocksSourceChanges) { setError("This receipt has recorded returns and cannot be corrected or voided. Do not void genuine returns to bypass this guard."); return; }
    const financial = ["create", "correct"].includes(form.kind);
    if (financial && receiptAmountError(form.amount)) { setError(receiptAmountError(form.amount)); return; }
    if (!window.crypto?.randomUUID) { setError("A secure browser connection is required to generate a receipt request ID. Use HTTPS or localhost."); return; }
    const body = { requestId: window.crypto.randomUUID() };
    let path = `/api/transactions/${transactionId}/funding-receipts`;
    if (form.kind !== "create") {
      body.expectedRevision = form.receipt.revision;
      path = `/api/funding-receipts/${form.receipt.id}/${{ correct: "corrections", void: "void", add: "documents", remove: "documents/remove" }[form.kind]}`;
    }
    if (financial) Object.assign(body, { amount: form.amount.trim(), currencyId: form.currency?.id, receivedDate: form.receivedDate, externalReference: form.externalReference.trim() || null, note: form.note.trim() || null, documentIds: form.documentIds.map(Number) });
    if (form.kind === "create" && form.confirmRequired) body.confirmApprovedFundingCurrency = form.confirmation;
    if (["void", "correct", "remove"].includes(form.kind)) body.reason = form.reason.trim();
    if (form.kind === "add") body.documentId = Number(form.documentId);
    if (form.kind === "remove") body.documentId = form.document.documentId;
    send({ path, body: JSON.stringify(body), form });
  };
  const download = async id => {
    setDownloading(id); setError("");
    try { await downloadDocument(id, authFetch); }
    catch (err) { if (alive.current) setError(err.message); }
    finally { if (alive.current) setDownloading(null); }
  };
  const showRelated = async id => {
    setError(""); setRelated(null);
    try {
      const response = await authFetch(`${BASE_URL}/api/funding-receipts/${id}`, { cache: "no-store" });
      const result = await safeReadJson(response);
      if (!response.ok || !result?.id) throw new Error(result?.message || "Could not load the related receipt.");
      if (alive.current) { setRelated(result); setRelatedOpenSequence(n => n + 1); }
    } catch (err) { if (alive.current) setError(err.message); }
  };
  const summary = data?.summary;
  const binding = data?.denominationConfirmation;
  const financialForm = form && ["create", "correct"].includes(form.kind);
  const evidenceForm = form && ["create", "correct", "add"].includes(form.kind);
  const pagination = data && <PaginationControls page={page} totalPages={Math.ceil(data.totalElements / 20)} totalElements={data.totalElements} onPage={setPage} label="receipts" countLabel="receipts" editorBlocked={Boolean(form)} disabled={busy || loading || !!form || !!pending} />;
  const receipts = <div className={styles.panel}>
    <GuidanceNote className={styles.hint}>Record incoming money against approved funding. These entries do not increase spending capacity and are not bank reconciliation. Voiding corrects an entry; it does not record a refund.</GuidanceNote>
    <div data-action-group="section" className={styles.actions}>{(loadError || error || documentError || !!pending) && <ActionButton type="button" disabled={busy || loading} onClick={refresh}>Retry receipts</ActionButton>}{can("create") && summary?.release?.remaining !== "0" && !form && !pending && <ActionButton type="button" onClick={() => open("create")}>Record funding receipt</ActionButton>}</div>
    {initialLoading && <LoadingState>Loading receipts…</LoadingState>}
    {loadError && <ErrorState>{loadError}</ErrorState>}
    {error && <ErrorState>{error}{(form || pending) && " Your input has been retained. Reload and review before making a new attempt."}</ErrorState>}
    {pending && <ErrorState as="div" ><p>A receipt request needs confirmation. Retry sends the exact same request and cannot create a duplicate for this request key. Do not enter it again as a new receipt.</p><ActionButton type="button" disabled={busy} onClick={() => send(pending)}>Retry same request</ActionButton></ErrorState>}
    {related && <aside ref={relatedRef} style={{ scrollMarginTop: 16 }} className={styles.entry} aria-label="Related receipt">
      <h4><RecordIcon type="transaction" />Related receipt #{related.id} · {related.financier?.name || "Name unavailable"} · {related.status}</h4>
      <p>{receiptMoney(related.amount)} {receiptCurrency(related.currency)} · Arrived {related.receivedDate}</p>
      <p>Entered {stamp(related.createdAt)} by {actor(related.createdBy)}</p>
      {related.voidReason && <p>Void reason: {related.voidReason}</p>}
      {related.note && <p>{related.note}</p>}
      <ul>{related.documents?.map(doc => <AttachmentItem key={doc.documentId}><DocumentLabel>{doc.documentName}</DocumentLabel> · Version {doc.versionNumber} <span data-action-group="section"><ActionButton type="button" disabled={!doc.downloadEligible || downloading != null} onClick={() => download(doc.documentId)}>Download related evidence #{doc.documentId} · {doc.documentName || "Name unavailable"}</ActionButton></span></AttachmentItem>)}</ul>
      <span data-action-group="section"><ActionButton type="button" onClick={() => setRelated(null)}><RecordIcon type="close" />Close related receipt</ActionButton></span>
    </aside>}
    {summary && <>
      <h4>{receiptStatus(summary.status)}</h4>
      <p className={styles.hint}>Current funding currency: {receiptCurrency(currency)}. Totals include all pages and exclude voided entries.</p>
      <DetailsGrid className={styles.totals}>{[["Approved funding", summary.approvedFunding], ["Received", summary.receivedTotal], [summary.release ? "Remaining to receive before releases" : "Remaining to receive", summary.remainingToReceive], ["Excess received", summary.excessReceived]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{receiptMoney(value)}</dd></div>)}</DetailsGrid>
      <GuidanceNote className={styles.hint}>These are gross receipts versus approved funding; recorded returns do not change remaining-to-receive or excess comparisons.</GuidanceNote>
      {!transaction && <FundingReturnSummary summary={summary.returns} />}
      {summary.status === "OVER_RECEIVED" && <AttentionNotice role="status">Receipts exceed approved funding. The excess does not increase spending capacity.</AttentionNotice>}
      {summary.totalsByCurrency?.map(total => <p key={total.currencyId}>Recorded {total.recordedLabel} (#{total.currencyId}): {receiptMoney(total.amount)}</p>)}
      {[...(summary.issues || []), ...(eligibility.issues || [])].filter((issue, index, all) => all.findIndex(item => item.code === issue.code) === index).map(issue => <AttentionNotice key={issue.code} role="status">{issue.message}</AttentionNotice>)}
      {(transaction?.lifecycleStatus === "APPROVED" || summary.release) && <CommitmentRelease
        key={transactionId} kind="FUNDING" id={transactionId} authFetch={authFetch} snapshot={summary.release}
        blocked={editingLocked || busy || !!form || !!pending || !!loadError} onChanged={() => { refresh(); onChanged?.(); }} />}
      {editingLocked && <AttentionNotice>Finish editing the transaction before changing receipts.</AttentionNotice>}
      {binding && <details className={styles.secondaryDetails}><summary>Currency confirmation details</summary><p className={styles.hint}>Currency interpretation adopted: {binding.capturedName} (#{binding.currencyId}), approved amount {receiptMoney(binding.approvedAmountAtConfirmation)}, by {actor(binding.confirmedBy)} on {stamp(binding.confirmedAt)}. This is not historical verification.{binding.labelChanged && ` Current label: ${binding.currentName}.`}</p></details>}
    </>}
    {form && !pending && <StepEditor title={<>{{ create: "Record funding receipt", correct: `Correct receipt #${form.receipt?.id} · ${form.receipt?.financier?.name || "Name unavailable"}`, void: `Void receipt #${form.receipt?.id} · ${form.receipt?.financier?.name || "Name unavailable"}`, add: `Add evidence to receipt #${form.receipt?.id} · ${form.receipt?.financier?.name || "Name unavailable"}`, remove: `Remove evidence from receipt #${form.receipt?.id} · ${form.receipt?.financier?.name || "Name unavailable"}` }[form.kind]}</>} description="Record received funding or a correction to its evidence and history. Review the amount, source and exact document versions before confirming." heading={<h4>{{ create: "Record funding receipt", correct: `Correct receipt #${form.receipt?.id} · ${form.receipt?.financier?.name || "Name unavailable"}`, void: `Void receipt #${form.receipt?.id} · ${form.receipt?.financier?.name || "Name unavailable"}`, add: `Add evidence to receipt #${form.receipt?.id} · ${form.receipt?.financier?.name || "Name unavailable"}`, remove: `Remove evidence from receipt #${form.receipt?.id} · ${form.receipt?.financier?.name || "Name unavailable"}` }[form.kind]}</h4>} footer={<><fieldset disabled={busy || !can(form.kind)}><ActionButton type="submit">{busy ? "Saving…" : "Confirm"}</ActionButton></fieldset><ActionButton type="button" disabled={busy || loading} onClick={refresh}>Reload for review (keep input)</ActionButton><ActionButton type="button" disabled={busy} onClick={() => { setForm(null); setError(""); }}>Close editor</ActionButton></>} scrollKey={form.kind} className={styles.form} onSubmit={submit}>

      <fieldset disabled={busy || !can(form.kind)}>
        {financialForm && <>
          <p>Receipt currency: <strong>{receiptCurrency(form.currency)}</strong></p>
          <div className={styles.grid}><label>Amount received<input required inputMode="decimal" value={form.amount} onChange={event => change("amount", event.target.value)} /></label><label>Arrival date<input required type="date" min="1000-01-01" max={stockholmToday()} value={form.receivedDate} onChange={event => change("receivedDate", event.target.value)} /></label></div>
          <label>External reference (optional)<input maxLength={150} value={form.externalReference} onChange={event => change("externalReference", event.target.value)} /></label>
          <label>Note (optional)<textarea maxLength={1000} value={form.note} onChange={event => change("note", event.target.value)} /></label>
          {form.kind === "create" && form.confirmRequired && <label><input required type="checkbox" checked={form.confirmation} onChange={event => change("confirmation", event.target.checked)} /> I adopt {receiptCurrency(form.currency)} as the denomination of this transaction’s approved funding. This confirms an interpretation now, not historical verification.</label>}
          {form.kind === "correct" && <GuidanceNote className={styles.hint}>This will void the original and create a new receipt. Original evidence stays with the original; select evidence explicitly for the replacement.</GuidanceNote>}
        </>}
        {["void", "correct", "remove"].includes(form.kind) && <label>Reason (required)<textarea required maxLength={1000} value={form.reason} onChange={event => change("reason", event.target.value)} /></label>}
        {form.kind === "remove" && <p>Remove the association to {form.document.documentName}? The file and historical audit evidence remain.</p>}
        {evidenceForm && <>
          <label><input type="checkbox" checked={historical} onChange={event => { setHistorical(event.target.checked); setForm(current => ({ ...current, documentIds: [], documentId: "" })); }} /> Include active historical document versions</label>
          {documentError && <ErrorState>{documentError}</ErrorState>}
          <label>{form.kind === "add" ? "Exact document version" : "Evidence versions (optional; select one or more)"}<DocumentVersionSelect documents={documents.filter(doc => form.kind !== "add" || !form.receipt.documents?.some(link => link.documentId === doc.id))}  multiple={form.kind !== "add"} required={form.kind === "add"} value={form.kind === "add" ? form.documentId : form.documentIds} onChange={event => form.kind === "add" ? change("documentId", event.target.value) : change("documentIds", Array.from(event.target.selectedOptions, option => option.value))}>
            {form.kind === "add" && <option value="">Select a document version</option>}

          </DocumentVersionSelect></label>
          <GuidanceNote className={styles.hint}>Links retain the exact selected version. Upload new files in Documents. Draft/Final does not mean evidence has been verified.</GuidanceNote>
        </>}

      </fieldset>

      {form.receipt && data && !data.content.some(row => row.id === form.receipt.id && row.revision === form.receipt.revision) && <p role="status">This draft keeps the original revision. Close the editor and reopen the action after reviewing current receipts to use a new revision.</p>}
    </StepEditor>}
    {!initialLoading && data?.content.length === 0 && <EmptyState>No receipts on this page.</EmptyState>}
    {data?.content.map(receipt => <RecordCard as="article" type="transaction" label={<> Receipt </>}  key={receipt.id} className={`${styles.entry} ${receipt.status === "VOIDED" ? styles.voided : ""}`} aria-label={`Receipt ${receipt.id}`}>
      <h4>Receipt #{receipt.id} · {receipt.financier?.name || "Name unavailable"} · {receipt.status === "VOIDED" ? "Voided" : "Recorded"}</h4>
      <p><strong>{receiptMoney(receipt.amount)} {receiptCurrency(receipt.currency)}</strong> · Arrived {receipt.receivedDate}</p>
      {receipt.currency?.labelChanged && <p className={styles.hint}>Current currency label: {receipt.currency.currentName}. The recorded label above is retained.</p>}
      <p>Financier: {receipt.financier?.name || "Unknown"}</p>
      <details className={styles.secondaryDetails}><summary>Reference and recording details</summary><DetailsGrid aria-label="Record reference and attribution"><div><dt>Reference</dt><dd>{receipt.externalReference || "Not provided"}</dd></div><div><dt>Recorded by</dt><dd>{actor(receipt.createdBy)}</dd></div><div><dt>Recorded on</dt><dd>{stamp(receipt.createdAt)}</dd></div></DetailsGrid></details><RecordExcerpt text={receipt.note} label="Note" />
      {receipt.status === "VOIDED" && <p>Voided {stamp(receipt.voidedAt)} by {actor(receipt.voidedBy)} · {receipt.voidReason}</p>}
      {receipt.replacesReceiptId && <p>Corrects <ActionButton type="button" onClick={() => showRelated(receipt.replacesReceiptId)}>receipt #{receipt.replacesReceiptId}</ActionButton>.</p>}
      {receipt.replacementReceiptId && <p>Replaced by <ActionButton type="button" onClick={() => showRelated(receipt.replacementReceiptId)}>receipt #{receipt.replacementReceiptId}</ActionButton>.</p>}
      <ul className={styles.evidence}>{receipt.documents?.map(doc => <AttachmentItem key={doc.documentId}><DocumentLabel>{doc.documentName}</DocumentLabel> · v{doc.versionNumber} · {doc.status || "Unknown status"}{doc.hasNewerVersion && " · Newer version exists; this evidence retains its version"}{!doc.downloadEligible && " · Unavailable for download"}<RecordCardActions as="div" placement="section" className={styles.actions}><ActionButton type="button" disabled={!doc.downloadEligible || downloading != null} onClick={() => download(doc.documentId)}>Download evidence #{doc.documentId} · {doc.documentName || "Name unavailable"}</ActionButton>{receipt.status === "RECORDED" && can("remove") && <ActionButton editorBlocked={Boolean(form)} type="button" disabled={busy || !!form || !!pending} onClick={() => open("remove", receipt, doc)}>Remove evidence #{doc.documentId} · {doc.documentName || "Name unavailable"}</ActionButton>}</RecordCardActions></AttachmentItem>)}</ul>
      {!receipt.documents?.length && <EmptyState className={styles.hint}>No evidence linked.</EmptyState>}
      {receipt.returns?.blocksSourceChanges && <AttentionNotice>Recorded returns prevent correcting or voiding this receipt. Do not void genuine returned money to bypass this guard.</AttentionNotice>}
      {receipt.returns?.sourceChangeIssues?.map(issue => <AttentionNotice key={issue.code}>{issue.message}</AttentionNotice>)}
      {receipt.status === "RECORDED" && <RecordCardActions as="div" placement="section" className={styles.actions}>{[["add", "Add evidence"], ["correct", "Correct receipt"], ["void", "Void receipt"]].map(([kind, label]) => can(kind) && <ActionButton editorBlocked={Boolean(form)} key={kind} type="button" disabled={busy || !!form || !!pending || (["correct", "void"].includes(kind) && receipt.returns?.blocksSourceChanges)} onClick={() => open(kind, receipt)}>{label} #{receipt.id} · {receipt.financier?.name || "Name unavailable"}</ActionButton>)}</RecordCardActions>}
    </RecordCard>)}
    {pagination}
  </div>;
  if (!transaction) return receipts;
  const returns = <div className={styles.panel}>
    {summary && <FundingReturnSummary summary={summary.returns} />}
    {data && !data.content.length && <EmptyState>No receipts on this page. A return must refer to a recorded receipt.</EmptyState>}
    {data?.content.map(receipt => <React.Fragment key={receipt.id}>
      {receipt.returns ? <FundingReturns receipt={receipt} refreshKey={`${revision}:${refreshKey}`} editingLocked={editingLocked || busy || !!form || !!pending} onChanged={() => { refresh(); onChanged?.(); }} /> : <GuidanceNote className={styles.hint}>Returns feature unavailable for this receipt. Refresh after backend deployment; absence does not mean zero returns.</GuidanceNote>}
    </React.Fragment>)}
    {pagination}
  </div>;
  return <FundingTimeline transaction={transaction} financier={financier} budget={budget} assignments={assignments}
    summary={summary} loading={initialLoading} error={loadError} retry={refresh} receipts={receipts} returns={returns}>
    {children}
  </FundingTimeline>;
}

export default function FundingReceipts(props) {
  if (!Number.isSafeInteger(Number(props.transactionId)) || Number(props.transactionId) <= 0) return null;
  return <ReceiptsPanel key={props.transactionId} {...props} />;
}
