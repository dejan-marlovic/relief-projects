import { reviewLink, useReviewTarget, useReviewFocus } from "./CloseoutNavigation";
import CloseoutReview from "./CloseoutReview";
import StepEditor from "../StepEditor/StepEditor";
import AttentionNotice from "../AttentionNotice/AttentionNotice";
import { ErrorState, LoadingState } from "../ReadState/ReadState";
import AttachmentItem from "../AttachmentItem/AttachmentItem";
import GuidanceNote from "../GuidanceNote/GuidanceNote";
import ActionButton from "../ActionButton/ActionButton";
import RecordIcon from "../../components/RecordIcon/RecordIcon";
import { useOpenEditor } from "../../context/OpenEditorContext";
import DocumentLabel from "../DocumentLabel/DocumentLabel";
import useRefreshLoading from "../../hooks/useRefreshLoading";
import useAutomaticRead from "../../hooks/useAutomaticRead";
import { HistoryPagination, HistoryTimeline, SnapshotHistoryEntry } from "../ActivityHistory/ActivityHistory";
import ArchiveAttribution from "./ArchiveAttribution";
import { WorkflowIntro, WorkflowStep, HistoryIntro } from "../Workflow/Workflow";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BASE_URL } from "../../config/api";
import { createAuthFetch, safeReadJson } from "../../utils/http";
import { downloadDocument } from "../../utils/documentDownload";
import { stockholmToday } from "../../utils/fundingReceipts";
import { useUnsavedChange } from "../../context/UnsavedChangesContext";
import { DecisionSnapshot, Observation, FinancialRow, ArchiveReview, readable } from "./CloseoutViews";
import styles from "./ProjectCloseout.module.scss";

const actions = { confirmReview: ["canConfirmArchiveReview", "Confirm review basis", "/archive-review", "PUT"], unresolvedReview: ["canWithdrawArchiveReview", "Mark basis unresolved", "/archive-review", "PUT"], acceptance: ["canEditAcceptance", "Record / update final-report acceptance", "/final-report-acceptance", "PUT"], close: ["canClose", "Record administrative closeout", "/close", "POST"], reopen: ["canReopen", "Reopen closeout", "/reopen", "POST"], archive: ["canMarkArchived", "Record / reaffirm archive filing", "/archive", "PUT"], revoke: ["canRevokeArchive", "Unarchive project", "/archive/revoke", "POST"] };
async function read(response) {
  const body = await safeReadJson(response);
  if (!response.ok) throw new Error([...new Set([body?.message, ...Object.values(body?.fieldErrors || {})].filter(Boolean))].join(" ") || `Request failed (${response.status}).`);
  if (!body) throw new Error("The server response could not be read.");
  return body;
}
function FinancialAttention({ endpoint, authFetch, revision }) {
  const [page, setPage] = useState(0), [data, setData] = useState(null), [error, setError] = useState("");
  useEffect(() => { setData(null); }, [endpoint, page]);
  useEffect(() => {
    const controller = new AbortController(); setError("");
    authFetch(`${endpoint}/financial-attention?page=${page}&size=20`, { signal: controller.signal, cache: "no-store" }).then(read).then(value => { if (!Array.isArray(value.content)) throw new Error("Invalid financial diagnostics response."); if (!controller.signal.aborted) setData(value); }).catch(err => { if (!controller.signal.aborted) { setData(null); setError(err.message); } });
    return () => controller.abort();
  }, [endpoint, authFetch, page, revision]);
  return <section aria-label="Financial attention"><h4>Financial record observations</h4><GuidanceNote className={styles.hint}>All discovered records are included, including normal statuses. No project balance or reconciled result is calculated.</GuidanceNote>{error && <ErrorState>{error}</ErrorState>}{!data && !error && <LoadingState>Loading financial observations…</LoadingState>}
    {data && <>{data.content.map((row,index) => <FinancialRow key={`${row.recordType}-${row.recordId ?? index}`} row={row} />)}{!data.content.length && <p>No financial records in this view.</p>}<div data-action-group="section" className={styles.actions}><ActionButton disabled={!page} onClick={() => setPage(p => p - 1)}>Previous financial page</ActionButton><span>Page {data.totalPages ? page + 1 : 0} of {data.totalPages} · {data.totalElements} records</span><ActionButton disabled={page + 1 >= data.totalPages} onClick={() => setPage(p => p + 1)}>Next financial page</ActionButton></div></>}
  </section>;
}
export function CloseoutPanel({ projectId, refreshKey }) {
  const navigate = useNavigate(), authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  const endpoint = `${BASE_URL}/api/projects/${projectId}/closeout`;
  const [data, setData] = useState(null), [history, setHistory] = useState(null), [historyPage, setHistoryPage] = useState(0);
  const [loading, setLoading, initialLoading] = useRefreshLoading(true, projectId), [loadError, setLoadError] = useState(""), [historyError, setHistoryError] = useState("");
  const [revision, setRevision] = useState(0), [form, setForm] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [blocked, setBlocked] = useState(false);
  const [documents, setDocuments] = useState([]), [documentError, setDocumentError] = useState(""), [financeOpen, setFinanceOpen] = useState(false), [downloading, setDownloading] = useState(null);
  const alive = useRef(true), pending = useRef(false), formRef = useRef(null);
  useOpenEditor(formRef, !!form, "Closeout decision");
  const formAction = form?.action;
  useEffect(() => {
    if (!formAction || !formRef.current) return;
    formRef.current.focus({ preventScroll: true });
    formRef.current.scrollIntoView?.({
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
  }, [formAction]);
  const refresh = () => setRevision(n => n + 1);
  useUnsavedChange(`closeout-${projectId}`, Boolean(form));
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useAutomaticRead(React.useCallback(async (controller, background) => {
    if (!background) { setLoading(true); setLoadError(""); }
    await authFetch(endpoint, { signal: controller.signal, cache: "no-store" }).then(read).then(value => { if (!Number.isInteger(value.revision) || !value.permissions || !value.readiness) throw new Error("Invalid closeout response."); if (!controller.signal.aborted) { setData(value); setLoadError(""); } }).catch(err => { if (!controller.signal.aborted) { setData(null); setLoadError(err.message); } }).finally(() => { if (!background && !controller.signal.aborted) setLoading(false); });
  }, [endpoint, authFetch, revision, refreshKey, setLoading]), loading || busy || !!form || !!downloading);
  useEffect(() => { setHistory(null); }, [endpoint, historyPage]);
  useAutomaticRead(React.useCallback(async (controller, background) => {
    if (!background) { setHistoryError(""); }
    await authFetch(`${endpoint}/history?page=${historyPage}&size=20`, { signal: controller.signal, cache: "no-store" }).then(read).then(value => { if (!Array.isArray(value.content)) throw new Error("Invalid decision history response."); if (!controller.signal.aborted) { setHistory(value); setHistoryError(""); } }).catch(err => { if (!controller.signal.aborted) { setHistory(null); setHistoryError(err.message); } });
  }, [endpoint, authFetch, revision, refreshKey, historyPage]), loading || busy || !!form || !!downloading);
  const choosingEvidence = form?.action === "acceptance";
  useEffect(() => {
    const controller = new AbortController(); setDocuments([]); setDocumentError("");
    if (!choosingEvidence) return undefined;
    authFetch(`${BASE_URL}/api/documents/project/${projectId}`, { signal: controller.signal, cache: "no-store" }).then(read).then(value => { if (!Array.isArray(value)) throw new Error("Could not load document versions."); if (!controller.signal.aborted) setDocuments(value.filter(d => d.isDeleted === false && String(d.projectId) === String(projectId))); }).catch(err => { if (!controller.signal.aborted) setDocumentError(err.message); });
    return () => controller.abort();
  }, [choosingEvidence, authFetch, projectId, revision]);
  const open = action => {
    const acceptance = data.acceptance || {}, archive = data.archive || {};
    setBlocked(false); setError("");
    setForm({ action, expectedRevision: data.revision, reason: "", status: acceptance.status === "NOT_APPLICABLE" ? "NOT_APPLICABLE" : "ACCEPTED", acceptedDate: acceptance.acceptedDate || stockholmToday(), acceptedByLabel: acceptance.acceptedByLabel || "", notApplicableReason: acceptance.notApplicableReason || "", documentIds: (acceptance.documentIds || []).map(String), evidenceReviewed: false, closedDate: stockholmToday(), acknowledgeOutstanding: false, outstandingReason: "", archivedDate: archive.archivedDate || stockholmToday(), physicalArchiveReference: archive.physicalArchiveReference || "", digitalArchiveReference: archive.digitalArchiveReference || "", archiveNote: archive.archiveNote || "" });
  };
  const change = (field,value) => setForm(current => ({ ...current, [field]: value }));
  const submit = async event => {
    event.preventDefault();
    if (!form || blocked || pending.current || loading || form.expectedRevision !== data?.revision || !data?.permissions?.[actions[form.action][0]]) return;
    if (["confirmReview", "unresolvedReview"].includes(form.action) && data?.capabilities?.archiveReviewVersion !== 1) return;
    if (!form.reason.trim()) { setError("Enter a reason for this decision."); return; }
    const body = { expectedRevision: form.expectedRevision, reason: form.reason.trim() };
    if (form.action === "confirmReview" || form.action === "unresolvedReview") body.status = form.action === "confirmReview" ? "CONFIRMED" : "UNRESOLVED";
    if (form.action === "acceptance") {
      if (!form.evidenceReviewed) { setError("Review and confirm the exact evidence selection, including an empty selection."); return; }
      Object.assign(body, { status: form.status, documentIds: form.documentIds.map(Number) }, form.status === "ACCEPTED" ? { acceptedDate: form.acceptedDate, acceptedByLabel: form.acceptedByLabel.trim() } : { notApplicableReason: form.notApplicableReason.trim() });
    }
    if (form.action === "close") Object.assign(body, { closedDate: form.closedDate, acknowledgeOutstanding: form.acknowledgeOutstanding, outstandingReason: form.outstandingReason.trim() || null });
    if (form.action === "archive") Object.assign(body, { archivedDate: form.archivedDate, physicalArchiveReference: form.physicalArchiveReference.trim(), digitalArchiveReference: form.digitalArchiveReference.trim(), archiveNote: form.archiveNote.trim() || null });
    pending.current = true; setBusy(true); setError("");
    try {
      const result = await read(await authFetch(`${endpoint}${actions[form.action][2]}`, { method: actions[form.action][3], headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
      if (!Number.isInteger(result.revision)) throw new Error("The decision result is uncertain.");
      if (alive.current) { setData(result); setForm(null); setBlocked(false); }
    } catch (err) { if (alive.current) { setError(`${err.message} Review refreshed state and decision history. Your draft and original revision are retained; nothing will be retried automatically.`); setBlocked(true); } }
    finally { pending.current = false; if (alive.current) { setBusy(false); setHistoryPage(0); refresh(); } }
  };
  const download = async id => { setDownloading(id); try { await downloadDocument(id,authFetch); } catch (err) { if (alive.current) setError(err.message); } finally { if (alive.current) setDownloading(null); } };
  const stale = form && data && form.expectedRevision !== data.revision;
  const warnings = data?.readiness?.warnings || [];
  const decisionButtons = names => <div data-action-group="section" className={styles.actions}>{names.map(action => data?.permissions?.[actions[action][0]] && <ActionButton editorBlocked={Boolean(form)} type="button" key={action} disabled={loading || busy || !!form} onClick={() => open(action)}>{actions[action][1]}</ActionButton>)}</div>;
  return <div className={styles.panel}>
    <ArchiveAttribution value={data} />
    <GuidanceNote className={styles.hint}>Administrative closeout is a recorded decision. It does not certify reconciled accounts, complete evidence or verified filing, and closeout alone does not lock project work. Archiving locks project data until an authorised user explicitly unarchives it. Downloads, history and storage-review decisions remain available.</GuidanceNote>
    <div data-action-group="section" className={styles.actions}>{(loadError || historyError || documentError || error || blocked) && <ActionButton type="button" onClick={refresh} disabled={busy || loading}>Retry closeout and observations</ActionButton>}<Link to={reviewLink("/documents", projectId)}>Document checklist</Link><Link to={reviewLink("/risks", projectId)}><RecordIcon type="open" />Open risks</Link><Link to={reviewLink("/follow-ups", projectId)}><RecordIcon type="open" />Open follow-ups</Link></div>
    {initialLoading && <LoadingState>Loading closeout…</LoadingState>}{loadError && <ErrorState>{loadError}</ErrorState>}{error && <ErrorState>{error}</ErrorState>}
    {data && <>
      {data.closeoutReviewRequired && <ErrorState>Closeout review required: acceptance changed. Reopen and close explicitly to reaffirm the decision.</ErrorState>}
      {data.archive?.reviewRequired && <ErrorState>Archive review required. Unarchive before changing project data or reaffirming closeout and filing. Unarchiving does not move files.</ErrorState>}
      <WorkflowIntro>Record final-report acceptance, review outstanding work and decide on administrative closeout. Then record where the project has been filed. These are separate human decisions; project work remains accessible.</WorkflowIntro><WorkflowStep number={1} title="Record final-report acceptance" description="Record acceptance by the relevant party, or explain why it is not applicable. Select exact supporting document versions if available."><DecisionSnapshot value={data} section="acceptance" />{decisionButtons(["acceptance"])}</WorkflowStep><WorkflowStep number={2} title="Review and close administratively" description="Consider the current checklist, risks, follow-ups and financial warnings. Explain outstanding items when closing; a closeout decision does not certify financial completion."><DecisionSnapshot value={data} section="closeout" />
      <h4>Current attention and coverage</h4><CloseoutReview data={data} projectId={projectId} authFetch={authFetch} revision={revision + ":" + refreshKey} acceptanceAction={decisionButtons(["acceptance"])} />
      {data.issues?.filter(issue => issue.code !== "FINAL_REPORT_DECISION_REQUIRED").map((issue,index) => <AttentionNotice key={index}>{issue.message}</AttentionNotice>)}
      {decisionButtons(["close", "reopen"])}</WorkflowStep><WorkflowStep number={3} title="Record archive filing" description="After closeout, record the physical and digital archive references. Archiving locks project data without moving files. Archived projects can be shown in the project selector. Unarchive explicitly before making changes."><DecisionSnapshot value={data} section="archive" />{decisionButtons(["archive", "revoke"])}</WorkflowStep>
      <WorkflowStep number={4} title="Review the digital storage date" description="Confirm which donor final-report approval establishes the ten-year storage review date, or explain why the basis remains unresolved. This does not authorise destruction or determine paper-storage timing.">
        {data.capabilities?.archiveReviewVersion === 1 ? <><ArchiveReview value={data} />{decisionButtons(["confirmReview", "unresolvedReview"])}</> : <p>Storage review is unavailable with this backend version.</p>}
      </WorkflowStep>
    </>}
    {form && <StepEditor nativeFormRef={formRef} title="Closeout decision" description="Record the selected acceptance, closeout or archive decision. Review the current observations and supporting evidence before saving." heading={<h4>{actions[form.action][1]}</h4>} footer={<><fieldset disabled={busy}><ActionButton type="submit" disabled={blocked || stale || loading || !data?.permissions?.[actions[form.action][0]]}>Save decision</ActionButton></fieldset><ActionButton type="button" disabled={busy} onClick={() => { setForm(null); setBlocked(false); setError(""); }}>Close editor</ActionButton></>}  tabIndex={-1} className={styles.form} aria-label="Closeout decision" onSubmit={submit}>
      <p>Draft revision {form.expectedRevision}. Current revision: {data?.revision ?? "Unavailable"}.</p>
      {(blocked || stale) && <ErrorState as="div" ><GuidanceNote>Review current decisions and history below before continuing. If the intended decision already succeeded, close this editor.</GuidanceNote><ActionButton type="button" disabled={busy || loading || !data || !history || !!historyError} onClick={() => { setForm(current => ({ ...current, expectedRevision: data.revision })); setBlocked(false); setError(""); }}>I reviewed state and history; use current revision</ActionButton></ErrorState>}
      <fieldset disabled={busy}>
        {form.action === "acceptance" && <>
          <label>Final-report decision<select value={form.status} onChange={e => change("status",e.target.value)}><option value="ACCEPTED">Acceptance obtained</option><option value="NOT_APPLICABLE">Not applicable</option></select></label>
          <GuidanceNote className={styles.hint}>Acceptance is your project-level assertion that applicable acceptances were obtained, not verification by this application.</GuidanceNote>
          {form.status === "ACCEPTED" ? <><label>Acceptance date<input required type="date" min="1000-01-01" max={stockholmToday()} value={form.acceptedDate} onChange={e => change("acceptedDate",e.target.value)} /></label><label>Accepted by (donor / accepting party)<input required maxLength={255} value={form.acceptedByLabel} onChange={e => change("acceptedByLabel",e.target.value)} /></label></> : <label>Why final-report acceptance is not applicable<textarea required maxLength={1000} value={form.notApplicableReason} onChange={e => change("notApplicableReason",e.target.value)} /></label>}
          {documentError && <ErrorState>{documentError} You can refresh or explicitly choose no evidence.</ErrorState>}
          <fieldset><legend>Exact supporting versions (optional)</legend>{Array.from(new Map([...(data?.evidence || []).map(d => ({ ...d,id:d.documentId })), ...documents].map(d => [String(d.id),d])).values()).map(d => <label key={d.id}><input type="checkbox" checked={form.documentIds.includes(String(d.id))} onChange={e => setForm(current => ({ ...current, evidenceReviewed:false, documentIds: e.target.checked ? [...current.documentIds,String(d.id)] : current.documentIds.filter(id => id !== String(d.id)) }))} /> <DocumentLabel>{d.documentName || `Document #${d.id} · Name unavailable`}</DocumentLabel> · v{d.versionNumber ?? "Unknown"} (#{d.id}){d.documentDeleted && " · Unavailable; deselect to change acceptance"}</label>)}</fieldset>
          <label><input required type="checkbox" checked={form.evidenceReviewed} onChange={e => change("evidenceReviewed",e.target.checked)} /> I confirm these exact versions, or explicitly no evidence ({form.documentIds.length} selected). Replacements are never selected automatically.</label>
        </>}
        {form.action === "close" && <><label>Administrative closeout date<input required type="date" min={data?.acceptance?.status === "ACCEPTED" ? data.acceptance.acceptedDate : "1000-01-01"} max={stockholmToday()} value={form.closedDate} onChange={e => change("closedDate",e.target.value)} /></label><label><input type="checkbox" required={warnings.length > 0} checked={form.acknowledgeOutstanding} onChange={e => change("acknowledgeOutstanding",e.target.checked)} /> I considered and acknowledge the outstanding warnings shown above.</label><label>Why closure can proceed with outstanding items<textarea required={warnings.length > 0 || form.acknowledgeOutstanding} maxLength={1000} value={form.outstandingReason} onChange={e => change("outstandingReason",e.target.value)} /></label></>}
        {form.action === "archive" && <><GuidanceNote className={styles.hint}>This records filing and locks project data until explicitly unarchived. Both references are required plain text; no files are moved or verified.</GuidanceNote><label>Archive date<input required type="date" min={data?.closure?.closedDate || "1000-01-01"} max={stockholmToday()} value={form.archivedDate} onChange={e => change("archivedDate",e.target.value)} /></label>{[["physicalArchiveReference","Physical archive reference",500],["digitalArchiveReference","Digital archive reference",500],["archiveNote","Archive note (optional)",1000]].map(([field,label,max]) => <label key={field}>{label}<textarea required={field !== "archiveNote"} maxLength={max} value={form[field]} onChange={e => change(field,e.target.value)} /></label>)}</>}
        {form.action === "confirmReview" && <p>I confirm that the current acceptance date ({data?.acceptance?.acceptedDate || "Unavailable"}) represents the applicable donor final-report approval event. Candidate storage review: {data?.archiveReviewObservation?.candidateDate || "Unavailable"}. If the event is ambiguous, close this editor and mark the basis unresolved.</p>}
        {form.action === "unresolvedReview" && <p>Explain why the donor approval basis is unresolved. This withdraws the effective review schedule; earlier decisions remain in history.</p>}
        <label>Decision reason<textarea required maxLength={1000} value={form.reason} onChange={e => change("reason",e.target.value)} /></label>

      </fieldset>
    </StepEditor>}
    {!!data?.evidence?.length && <section><h4>Current acceptance evidence</h4><ul>{data.evidence.map(d => <AttachmentItem key={d.documentId}><DocumentLabel>{d.documentName || `Document #${d.documentId} · Name unavailable`}</DocumentLabel> · Version {d.versionNumber ?? "Unknown"}{!d.downloadEligible && " · Unavailable"} <span data-action-group="section"><ActionButton type="button" disabled={!d.downloadEligible || downloading != null} onClick={() => download(d.documentId)}>Download version #{d.documentId} · {d.documentName || "Name unavailable"}</ActionButton></span></AttachmentItem>)}</ul></section>}
    <details onToggle={e => { if (e.currentTarget === e.target) setFinanceOpen(e.currentTarget.open); }}><summary>Financial attention details</summary>{financeOpen && <FinancialAttention endpoint={endpoint} authFetch={authFetch} revision={revision} />}</details>
    <section aria-label="Closeout decision history"><h4>Retained decision history</h4><HistoryIntro>Trace acceptance, closeout, reopening and archive decisions with the observations retained at each decision.</HistoryIntro>{historyError && <ErrorState>{historyError}</ErrorState>}{!history && !historyError && <p>Loading decision history…</p>}{history && <>{!history.content.length && <p>No decisions recorded.</p>}<HistoryTimeline>{history.content.map(event => <SnapshotHistoryEntry key={event.id} event={event} title={event.action === "ARCHIVE" ? "Project archived" : event.action === "REVOKE_ARCHIVE" ? "Project unarchived" : readable(event.action)} Snapshot={DecisionSnapshot}>{event.warningObservation && <details><summary>Warnings observed at decision</summary><Observation value={event.warningObservation} /></details>}</SnapshotHistoryEntry>)}</HistoryTimeline><HistoryPagination page={historyPage} totalPages={history?.totalPages} totalElements={history?.totalElements} onPage={setHistoryPage} disabled={busy} /></>}</section>
  </div>;
}
export default function ProjectCloseout({ projectId }) {
  const target = useReviewTarget();
  const focusReview = useReviewFocus();
  const [opened, setOpened] = useState(false), [entry, setEntry] = useState(0);
  if (!projectId) return null;
  return <details ref={target ? focusReview : undefined} data-mobile-tile="Closeout & archive" className={styles.section} onToggle={e => { if (e.currentTarget === e.target && e.currentTarget.open) { setOpened(true); setEntry(n => n+1); } }}><summary>Closeout &amp; archive</summary>{opened && <CloseoutPanel key={projectId} projectId={projectId} refreshKey={entry} />}</details>;
}
