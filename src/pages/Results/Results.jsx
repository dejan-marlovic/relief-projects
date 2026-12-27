import RecordMeta from "../../components/RecordMeta/RecordMeta";
import { ErrorState, EmptyState } from "../../components/ReadState/ReadState";
import FilterPanel from "../../components/FilterPanel/FilterPanel";
import RecordHeader from "../../components/RecordHeader/RecordHeader";
import ExpandableRecordCard from "../../components/RecordCard/ExpandableRecordCard";
import RecordWorkspace from "../../components/RecordCard/RecordWorkspace";
import RecordExcerpt from "../../components/RecordCard/RecordExcerpt";
import AttachmentItem from "../../components/AttachmentItem/AttachmentItem";
import RecordCard, { RecordCardActions } from "../../components/RecordCard/RecordCard";
import GuidanceNote from "../../components/GuidanceNote/GuidanceNote";
import ActionButton, { RecordToggle } from "../../components/ActionButton/ActionButton";
import RecordIcon from "../../components/RecordIcon/RecordIcon";
import DocumentLabel from "../../components/DocumentLabel/DocumentLabel";
import { HistoryTimeline, SnapshotHistoryEntry } from "../../components/ActivityHistory/ActivityHistory";
import { WorkflowIntro, WorkflowStep, HistoryIntro } from "../../components/Workflow/Workflow";
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ProjectContext } from "../../context/ProjectContext";
import { useUnsavedChange } from "../../context/UnsavedChangesContext";
import { BASE_URL } from "../../config/api";
import { createAuthFetch } from "../../utils/http";
import { downloadDocument } from "../../utils/documentDownload";
import { blankIndicator, indicatorDraft, readIndicator, useIndicatorRead, words } from "./indicatorApi";
import { Attribution, HistorySnapshot, Issues, MeasurementBasis, Pagination, ReadState, ResultSummary } from "./ResultViews";
import ResultsEditor, { indicatorDirty, indicatorSignature } from "./ResultsEditor";
import { notifySuccess } from "../../utils/successNotifications";
import useScrollToEditor from "../../hooks/useScrollToEditor";
import styles from "./Results.module.scss";

function Evidence({ expanded, result, endpoint, authFetch, refresh, open, locked }) {
  const [page, setPage] = useState(0), [error, setError] = useState("");
  // The result already includes the first page of evidence, including removed links.
  const embedded = page === 0 && Array.isArray(result.evidence?.content);
  const state = useIndicatorRead(authFetch, embedded ? null : `${endpoint}/results/${result.id}/evidence?page=${page}&size=20`, refresh);
  const data = embedded ? result.evidence : state.data;
  return <section aria-label={`Evidence for report ${result.id}`} className={styles.evidence}>
    <h5>Evidence{data && ` (${data.totalElements})`}</h5>
    {!embedded && <ReadState state={state} />}
    {error && <ErrorState>{error}</ErrorState>}
    {data?.content.map(e => <AttachmentItem as="article" data-mobile-tile="" className={styles.panel} key={e.id}>
      <strong><DocumentLabel>{e.capturedName || `Document #${e.documentId} · Name unavailable`} · Version {e.versionNumber ?? "unknown"}</DocumentLabel></strong>
      <p>{e.associationActive ? "Linked" : "Association removed"} · {words(e.availability)} · {e.currentStatus || "Unknown document status"}</p>
      {expanded && <p>Linked <Attribution at={e.linkedAt} actor={e.linkedBy} /></p>}
      {e.removedAt && <p>Removed <Attribution at={e.removedAt} actor={e.removedBy} /> · {e.removalReason}</p>}
      <div data-action-group="section" className={styles.actions}><ActionButton disabled={!e.downloadEligible} onClick={async () => { setError(""); try { await downloadDocument(e.documentId, authFetch); } catch (err) { setError(err.message); } }}>Download version {e.versionNumber ?? ""}</ActionButton>
        {expanded && e.permissions?.canRemove && <ActionButton editorBlocked="registered" disabled={locked || state.loading} onClick={() => open("remove", result, { ...e, page })}>Remove evidence #{e.id} · {e.capturedName || "Name unavailable"}</ActionButton>}
      </div>{expanded && <small>Availability describes metadata; downloading checks file availability.</small>}
    </AttachmentItem>)}
    {data && !data.content.length && <p>{page ? "No evidence on this page." : "No evidence linked."}</p>}
    {(page > 0 || data?.totalPages > 1) && <Pagination data={data} page={page} setPage={setPage} label="evidence" disabled={state.loading} />}
  </section>;
}
function Report({ initiallyOpen = false, result, endpoint, authFetch, refresh, open, indicator, locked }) {
  const indicatorName = result.basis?.name || indicator?.name;
  return <ExpandableRecordCard type="report" label="Result report" data-mobile-tile=""
    className={styles.panel} initiallyOpen={initiallyOpen}
    name={`result report #${result.id} through ${result.asOfDate}`}
    summary={<>
      <h4>{indicatorName && `${indicatorName} · `}Report #{result.id} · {words(result.state)} · Through {result.asOfDate}</h4>
      <p><strong>{result.value} {result.basis?.unit}</strong> · User reported</p>
      {result.supersedesResultId && <p>Corrects report #{result.supersedesResultId}.</p>}
      {result.successorResultId && <p>Replaced by report #{result.successorResultId}.</p>}
      {result.replacesVoidedResultId && <p>Reuses the date of voided report #{result.replacesVoidedResultId}.</p>}
      <Issues issues={result.issues} />
    </>}
    renderFooter={expanded => <Evidence expanded={expanded} result={result} endpoint={endpoint}
      authFetch={authFetch} refresh={refresh} open={open} locked={locked} />}>
    <RecordMeta><Attribution at={result.recordedAt} actor={result.recordedBy} /></RecordMeta>
    {result.notes && <p className={styles.text}>{result.notes}</p>}
    {result.reason && <p>Reason: {result.reason}</p>}
    <details><summary>Recorded measurement basis and target</summary><MeasurementBasis basis={result.basis} /></details>
    <div data-action-group="section" className={styles.actions}>
      {result.permissions?.canCorrect && <ActionButton editorBlocked="registered" disabled={locked} onClick={() => open("correct", result)}>Correct report #{result.id} · {indicatorName || "Name unavailable"}</ActionButton>}
      {result.permissions?.canVoid && <ActionButton editorBlocked="registered" disabled={locked} onClick={() => open("void", result)}>Void report #{result.id} · {indicatorName || "Name unavailable"}</ActionButton>}
      {result.permissions?.canAddEvidence && <ActionButton editorBlocked="registered" disabled={locked} onClick={() => open("evidence", result)}>Add evidence to #{result.id} · {indicatorName || "Name unavailable"}</ActionButton>}
      {result.state === "VOIDED" && indicator.permissions?.canRecordResult && <ActionButton editorBlocked="registered" disabled={locked} onClick={() => open("reuse", result)}>Report again for this date</ActionButton>}
    </div>
  </ExpandableRecordCard>;
}
function History({ endpoint, authFetch, refresh }) {
  const [page, setPage] = useState(0);
  const state = useIndicatorRead(authFetch, `${endpoint}/history?page=${page}&size=20`, refresh);
  return <section aria-label="Retained indicator history"><h4>Retained decision history</h4><HistoryIntro>Review indicator changes and recorded reports, including corrections and voids. Historical measurement definitions and targets remain part of each report.</HistoryIntro><ReadState state={state} /><HistoryTimeline>{state.data?.content.map(e => <SnapshotHistoryEntry key={e.id} event={e} title={words(e.action)} Snapshot={HistorySnapshot} />)}</HistoryTimeline><Pagination history data={state.data} page={page} setPage={setPage} label="history" disabled={state.loading} /></section>;
}

function IndicatorDetail({ openSequence = 0, id, endpoint: base, authFetch, refresh, reload, projectId, onClose, editingRef }) {
  const endpoint = `${base}/${id}`;
  const state = useIndicatorRead(authFetch, endpoint, refresh);
  const detailRef = useScrollToEditor((!!state.data) ? openSequence + 1 : false);
  const [page, setPage] = useState(0), [filters, setFilters] = useState({ state: "ALL", from: "", to: "" });
  const query = new URLSearchParams({ state: filters.state, page, size: 20 });
  if (filters.from) query.set("asOfFrom", filters.from); if (filters.to) query.set("asOfTo", filters.to);
  const reports = useIndicatorRead(authFetch, `${endpoint}/results?${query}`, refresh);
  const [form, setForm] = useState(null), [busy, setBusy] = useState(false), [inspectId, setInspectId] = useState(null);
  const inspected = useIndicatorRead(authFetch, inspectId ? `${endpoint}/results/${inspectId}` : null, refresh);
  const currentResult = useIndicatorRead(authFetch, form?.result ? `${endpoint}/results/${form.result.id}` : null, refresh);
  const currentEvidence = useIndicatorRead(authFetch, form?.action === "remove" ? `${endpoint}/results/${form.result.id}/evidence?page=${form.evidence.page}&size=20` : null, refresh);
  const reviewHistory = useIndicatorRead(authFetch, form?.reviewRequired ? `${endpoint}/history?page=0&size=20` : null, refresh);
  const pending = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useUnsavedChange(`indicator-${id}`, indicatorDirty(form) || busy);
  useEffect(() => { editingRef.current = !!form || busy; return () => { editingRef.current = false; }; }, [form, busy, editingRef]);
  const indicator = state.data;
  // Opening a draft is safe while retained data refreshes; save still requires fresh reads.
  const locked = busy || !!form || !state.data || !reports.data;
  function open(action, result, evidence) {
    setForm({ action, result, evidence, indicator, savedSignature: action === "edit" ? JSON.stringify(indicatorDraft(indicator)) : null, expectedRevision: indicator.revision, reason: "", draft: action === "edit" ? indicatorDraft(indicator) : { value: action === "correct" ? result.value : "", notes: action === "correct" ? result.notes || "" : "", asOfDate: action === "reuse" ? result.asOfDate : "", documentIds: [] } });
  }
  function allowed() {
    if (!form || !indicator) return false;
    const permission = { edit: "canEdit", report: "canRecordResult", reuse: "canRecordResult", delete: "canDelete", restore: "canRestore" }[form.action];
    if (permission) return indicator.permissions?.[permission];
    const resultPermission = { correct: "canCorrect", void: "canVoid", evidence: "canAddEvidence" }[form.action];
    if (resultPermission) return currentResult.data?.result?.permissions?.[resultPermission];
    return form.action === "remove" && currentEvidence.data?.content.some(e => e.id === form.evidence.id && e.permissions?.canRemove);
  }
  async function save(body) {
    if (pending.current || form.reviewRequired || state.loading || reports.loading || currentResult.loading || currentEvidence.loading || !allowed()) return;
    pending.current = true; setBusy(true);
    const { action, result, evidence } = form;
    let url = endpoint, method = "POST";
    if (action === "edit") method = "PUT";
    else if (["report", "reuse"].includes(action)) url += "/results";
    else if (action === "remove") url += `/results/${result.id}/evidence/${evidence.id}/remove`;
    else if (["correct", "void", "evidence"].includes(action)) url += `/results/${result.id}/${action}`;
    else url += `/${action}`;
    try {
      const saved = await authFetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, expectedRevision: form.expectedRevision }) }).then(readIndicator);
      if (action === "edit" && (!saved.id || !Number.isInteger(saved.revision))) throw new Error("Save response incomplete. Review the refreshed records before retrying.");
      if (alive.current) {
        if (action === "edit") setForm(f => ({ ...f, expectedRevision: saved.revision, savedSignature: indicatorSignature(form), error: "" }));
        else setForm(null);
        notifySuccess(action === "edit" ? "Indicator changes saved." : "Result action saved.");
      }
    } catch (e) {
      if (alive.current) { setForm(f => ({ ...f, error: e.message, reviewRequired: true })); if (e.existingResultId) setInspectId(e.existingResultId); }
    } finally { pending.current = false; if (alive.current) { setBusy(false); reload(); } }
  }
  return <RecordCard as="section" variant="detail" viewing toggle={<RecordToggle expanded={true} editorBlocked={Boolean(form)} disabled={busy || !!form} data-reveal-focus="" onClick={onClose}>Close indicator</RecordToggle>} type="indicator" label={<> Indicator </>} ref={detailRef}  className={styles.panel} style={{ scrollMarginTop: 16 }} aria-label="Indicator details"><ReadState state={state} />
    {indicator && <><h3>{indicator.name} · #{id}{indicator.isDeleted ? " · Deleted" : ""}</h3><WorkflowIntro>Define what you will measure, then record results for the reporting period. Each report is a full period-to-date snapshot; repeated reports are never added together.</WorkflowIntro><WorkflowStep number={1} title="Define the measurement" description="Set the population, unit, reporting dates, baseline and target. Measurement definitions become fixed after reporting; historical targets are retained."><p className={styles.text}>{indicator.definition}</p><RecordMeta>{indicator.periodStart} through {indicator.periodEnd} · {words(indicator.measurementType)} · {indicator.unit}</RecordMeta><p>Baseline: {indicator.baselineKnown ? `${indicator.baselineValue} ${indicator.unit} on ${indicator.baselineDate}` : "Unknown"}</p>{indicator.notes && <p>{indicator.notes}</p>}<Issues issues={indicator.issues} /></WorkflowStep>
      <ResultSummary summary={indicator.summary} unit={indicator.unit} direction={indicator.direction} />
      <RecordCardActions as="div" placement="section" className={styles.actions}>{[["canEdit", "edit", "Edit indicator"], ["canRecordResult", "report", "Record result"], ["canDelete", "delete", "Delete indicator"], ["canRestore", "restore", "Restore indicator"]].map(([p,a,label]) => indicator.permissions?.[p] && <ActionButton editorBlocked={Boolean(form)} key={a} disabled={locked} onClick={() => open(a)}>{label}</ActionButton>)}</RecordCardActions>
    </>}
    {form && <ResultsEditor form={form} setForm={setForm} indicator={indicator || form.indicator} authFetch={authFetch} projectId={projectId} busy={busy} refresh={refresh} blocked={!indicator || state.loading || !reports.data || reports.loading || currentResult.loading || currentEvidence.loading || reviewHistory.loading || (form.reviewRequired && !reviewHistory.data) || !allowed()} onCancel={() => setForm(null)} onSave={save} onReview={() => setForm(f => ({ ...f, expectedRevision: indicator.revision, reviewRequired: false, error: "" }))} />}
    {form && <><ReadState state={currentResult} /><ReadState state={currentEvidence} /><ReadState state={reviewHistory} /></>}
    {inspectId && <section className={styles.panel}><h4>Existing report for this date</h4><ReadState state={inspected} />{inspected.data?.result && indicator && <><p>Review this entry. Cancel the retained new-report draft before choosing an explicit correction.</p><Report initiallyOpen key={inspected.data.result.id} result={inspected.data.result} endpoint={endpoint} authFetch={authFetch} refresh={refresh} open={open} indicator={indicator} locked={locked} /></>}<RecordCardActions as="span" placement="section"><ActionButton onClick={() => setInspectId(null)}><RecordIcon type="close" />Close existing report</ActionButton></RecordCardActions></section>}
    <WorkflowStep number={2} title="Record and review results" description="Use Record result to enter the cumulative measurement through a reporting date. Correct or void an inaccurate report explicitly, and link supporting versions where useful. Numeric comparison is not outcome verification."><h3>Reports</h3><FilterPanel as="div" title="Filter reports" guidance={<>Choose report state and reporting date range to narrow this list. These filters do not change the latest-result summary, which uses all effective reports. Clear the dates to remove the date restriction.</>} className={styles.filters}><label>Report state<select value={filters.state} onChange={e => { setPage(0); setFilters(f => ({ ...f, state: e.target.value })); }}><option value="ALL">All, including corrected and voided</option><option value="EFFECTIVE">Effective only</option></select></label><label>Reporting date from<input type="date" value={filters.from} onChange={e => { setPage(0); setFilters(f => ({ ...f, from: e.target.value })); }} /></label><label>Reporting date to<input type="date" value={filters.to} onChange={e => { setPage(0); setFilters(f => ({ ...f, to: e.target.value })); }} /></label></FilterPanel>
    <ReadState state={reports} />{indicator && reports.data?.content.map(result => <Report key={result.id} result={result} endpoint={endpoint} authFetch={authFetch} refresh={refresh} open={open} indicator={indicator} locked={locked} />)}{reports.data && !reports.data.content.length && <EmptyState>No reports match these filters.</EmptyState>}<Pagination data={reports.data} page={page} setPage={setPage} label="reports" disabled={reports.loading} />
    </WorkflowStep><History endpoint={endpoint} authFetch={authFetch} refresh={refresh} />
  </RecordCard>;
}

export function ResultsRegister({ projectId, authFetch }) {
  const endpoint = `${BASE_URL}/api/projects/${projectId}/indicators`;
  const [openSequence, setOpenSequence] = useState(0);
  const [refresh, setRefresh] = useState(0), [page, setPage] = useState(0), [deleted, setDeleted] = useState(false), [selected, setSelected] = useState(null);
  const [form, setForm] = useState(null), [busy, setBusy] = useState(false);
  const pending = useRef(false), alive = useRef(true);
  const reload = () => setRefresh(n => n + 1);
  const detailEditing = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const refreshIfIdle = () => { if (!form && !busy && !detailEditing.current && document.visibilityState !== "hidden") setRefresh(n => n + 1); };
    window.addEventListener("focus", refreshIfIdle);
    const timer = setInterval(refreshIfIdle, 30000);
    return () => { window.removeEventListener("focus", refreshIfIdle); clearInterval(timer); };
  }, [form, busy]);
  const state = useIndicatorRead(authFetch, `${endpoint}?deleted=${deleted}&page=${page}&size=20`, refresh);
  useUnsavedChange(`new-indicator-${projectId}`, indicatorDirty(form) || busy);
  const current = useIndicatorRead(authFetch, form?.indicator ? `${endpoint}/${form.indicator.id}` : null, refresh);
  async function save(body) {
    if (pending.current || form.reviewRequired || state.loading || !(form.action === "edit" ? form.indicator?.permissions?.canEdit : state.data?.canCreate)) return;
    pending.current = true; setBusy(true);
    try {
      const editing = form.action === "edit";
      const data = await authFetch(editing ? `${endpoint}/${form.indicator.id}` : endpoint, { method: editing ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, ...(editing ? { expectedRevision: form.expectedRevision } : {}) }) }).then(readIndicator);
      if (!data.id || !Number.isInteger(data.revision)) throw new Error("Save response incomplete. Review the refreshed list before retrying.");
      if (alive.current) { setForm(f => ({ ...f, action: "edit", indicator: data, expectedRevision: data.revision, savedSignature: indicatorSignature(form), error: "" })); setDeleted(false); setPage(0); notifySuccess("Indicator saved."); }
    }
    catch (e) { if (alive.current) setForm(f => ({ ...f, error: e.message, reviewRequired: true })); }
    finally { pending.current = false; if (alive.current) { setBusy(false); reload(); } }
  }
  return <><div data-action-group="section" className={styles.actions}>{state.data?.canCreate && <ActionButton recordBlocked={Boolean(selected)} editorBlocked={Boolean(form)} disabled={busy || !!form || !!selected} onClick={() => setForm({ action: "create", draft: blankIndicator() })}>Create indicator</ActionButton>}</div>
    <FilterPanel as="div" title="Filter indicators" guidance={<>Show deleted indicators only switches between active indicators and retained deleted indicators. It does not delete or restore a record.</>} className={styles.filters}><label><input type="checkbox" checked={deleted} disabled={busy} onChange={e => { setDeleted(e.target.checked); setPage(0); }} />Show deleted indicators only</label></FilterPanel><ReadState state={state} />
    {state.data?.projectDeleted && <p>This project is inactive. Retained results are read-only.</p>}
    <RecordWorkspace className={styles.list} records={state.data?.content} selected={selected}
      onOpen={id => { setSelected(id); setOpenSequence(n => n + 1); }}
      detail={selected && <IndicatorDetail openSequence={openSequence} editingRef={detailEditing} key={selected} id={selected} endpoint={endpoint} projectId={projectId} authFetch={authFetch} refresh={refresh} reload={reload} onClose={() => setSelected(null)} />}>
      {(i, summaryProps, openProps) => (
        <RecordCard as="li" {...summaryProps} toggle={<RecordToggle expanded={false} recordBlocked={selected != null && selected !== i.id} editorBlocked={Boolean(form)} disabled={!!form || (selected != null && selected !== i.id)} {...openProps}>{`Open indicator #${i.id} · ${i.name || "Name unavailable"}`}</RecordToggle>} type="indicator" label={<> Indicator </>}  key={i.id}>
          <RecordHeader as="div" className={styles.heading}><h3><RecordIcon type="indicator" />{i.name}{i.isDeleted ? " · Deleted" : ""}</h3>
          </RecordHeader>
          <RecordMeta>{i.periodStart} through {i.periodEnd} · Target {i.targetValue} {i.unit}</RecordMeta><RecordExcerpt text={i.definition} label="Measurement" /><ResultSummary summary={i.summary} unit={i.unit} direction={i.direction} />
        </RecordCard>
      )}
    </RecordWorkspace>
    {state.data && !state.data.content.length && <p>No {deleted ? "deleted" : "active"} indicators on this page.</p>}
    <Pagination data={state.data} page={page} setPage={setPage} label="indicators" disabled={state.loading || busy} />
    {form && <ReadState state={current} />}
    {form && <ResultsEditor form={form} setForm={setForm} indicator={form.indicator} authFetch={authFetch} projectId={projectId} busy={busy} refresh={refresh} blocked={state.loading || current.loading || !(form.action === "edit" ? current.data?.permissions?.canEdit : state.data?.canCreate)} onSave={save} onCancel={() => setForm(null)} onReview={() => setForm(f => ({ ...f, ...(current.data ? { indicator: current.data, expectedRevision: current.data.revision } : {}), reviewRequired: false, error: "" }))} />}
  </>;
}
export default function Results() {
  const { selectedProjectId } = useContext(ProjectContext);
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  return <section data-page-shell="surface" className={styles.page}><h2>Project results & indicators</h2><GuidanceNote>Track user-reported measurements against defined targets. Each report covers the full period from its start through the reporting date. Repeated reports are never added together, and supporting documents do not certify outcomes.</GuidanceNote>{selectedProjectId ? <ResultsRegister key={selectedProjectId} projectId={selectedProjectId} authFetch={authFetch} /> : <p>Select a project to view its results.</p>}</section>;
}
