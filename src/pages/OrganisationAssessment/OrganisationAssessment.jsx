import useReadRefresh from "../../hooks/useReadRefresh";
import useHistoryReveal from "../../hooks/useHistoryReveal";
import DecisionPanel from "../../components/DecisionPanel/DecisionPanel";
import DetailsGrid from "../../components/DetailsGrid/DetailsGrid";
import AttentionNotice from "../../components/AttentionNotice/AttentionNotice";
import { EmptyState, ErrorState } from "../../components/ReadState/ReadState";
import RecordCard, { RecordCardActions } from "../../components/RecordCard/RecordCard";
import GuidanceNote from "../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../components/ActionButton/ActionButton";
import useScrollToEditor from "../../hooks/useScrollToEditor";
import DocumentLabel from "../../components/DocumentLabel/DocumentLabel";
import ReviewAttribution from "../../components/ReviewAttribution/ReviewAttribution";
import { HistoryTimeline, SnapshotHistoryEntry } from "../../components/ActivityHistory/ActivityHistory";
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BASE_URL } from "../../config/api";
import { ProjectContext } from "../../context/ProjectContext";
import { useUnsavedChange, useUnsavedChanges } from "../../context/UnsavedChangesContext";
import { createAuthFetch } from "../../utils/http";
import { downloadDocument } from "../../utils/documentDownload";
import { WorkflowIntro, WorkflowStep, HistoryIntro } from "../../components/Workflow/Workflow";
import { Attribution, Issues, Pagination, ReadState } from "../Results/ResultViews";
import { label, readManagement, useManagementRead } from "../Management/managementApi";
import TravelActionIcon, { approvalStyle } from "../Travel/TravelActionIcon";
import { commands, draftFrom, fields, decisionLabel, assessmentPayload } from "./assessmentApi";
import { assessmentDraftKey, readAssessmentDraft, storeAssessmentDraft, clearAssessmentDraft } from "./assessmentDrafts";
import AssessmentEditor from "./AssessmentEditor";
import AssessmentSnapshot from "./AssessmentSnapshot";
import layout from "./OrganisationAssessment.module.scss";
import styles from "../Travel/Travel.module.scss";

function Decision({ title, value }) {
  if (!value) return null;
  return <DecisionPanel title={title} attribution={<Attribution at={value.recordedAt} actor={value.actor} />} className={layout.decisionCard}>
    <p>Reviewed or submitted by <strong>{value.actor?.employeeName || value.actor?.username || "Unknown"}</strong></p>
    {value.decision && <p className={layout.outcome}>{decisionLabel(value.decision)}</p>}
    {value.decisionExplanation && <div className={layout.readingBlock}><h5>Decision explanation</h5><p>{value.decisionExplanation}</p></div>}
    {value.note && <div className={layout.readingBlock}><h5>Submission note</h5><p>{value.note}</p></div>}
    {value.evidenceGapExplanation && <div className={layout.readingBlock}><h5>Evidence limitations</h5><p>{value.evidenceGapExplanation}</p></div>}
    <details className={layout.disclosure}><summary>Frozen decision basis</summary><p>The assessment and evidence captured for this decision. Later changes do not rewrite this record.</p><AssessmentSnapshot value={value.basis} /></details>
    <details className={layout.disclosure}><summary>Record references</summary><p>History #{value.historyId} · Employee #{value.actor?.employeeId || "Unknown"}</p></details>
  </DecisionPanel>;
}
export function OrganisationAssessmentPanel({ relationshipId, authFetch }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyRef = useHistoryReveal(historyOpen);
  const base = `${BASE_URL}/api/project-organizations/${relationshipId}/assessment`;
  const [refresh, reload, poll] = useReadRefresh(), [form, setForm] = useState(null), [busy, setBusy] = useState(false);
  const [evidencePage, setEvidencePage] = useState(0), [historyPage, setHistoryPage] = useState(0), [removed, setRemoved] = useState(false), [downloadError, setDownloadError] = useState("");
  const pending = useRef(false), alive = useRef(true);
  const { confirmDiscardUnsavedChanges } = useUnsavedChanges();
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useUnsavedChange(`organisation-assessment-${relationshipId}`, !!form);
  const detail = useManagementRead(authFetch, base, refresh);
  const data = detail.data, record = data?.assessment;
  const detailRef = useScrollToEditor(!!data);
  const projectId = data?.scope?.projectId;
  const evidence = useManagementRead(authFetch, record ? `${base}/evidence?includeRemoved=${removed}&page=${evidencePage}&size=20` : null, refresh);
  const history = useManagementRead(authFetch, record ? `${base}/history?page=${historyPage}&size=20` : null, refresh);
  useEffect(() => {
    if (form || busy) return undefined;
    let timer;
    const update = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "hidden") {
        timer = setTimeout(poll, 100);
      }
    };
    window.addEventListener("focus", update);
    window.addEventListener("online", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("online", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [form, busy, poll]);
  const canAct = form && (form.action === "evidence-remove" ? evidence.data?.content.some(link => link.id === form.link.id && link.permissions?.canRemove) : data?.permissions?.[commands[form.action][1]]);
  const blocked = !data || detail.loading || !canAct || (form?.action === "evidence-remove" && evidence.loading);
  const reviewBlocked = blocked || (record && (history.loading || evidence.loading || history.data?.assessmentRevision !== record.revision || evidence.data?.assessmentRevision !== record.revision));
  const locked = busy || !!form || detail.loading;
  function open(action, link) {
    const storageKey = assessmentDraftKey(relationshipId, action, link?.id);
    const recovered = readAssessmentDraft(storageKey) || (action === "edit" ? readAssessmentDraft(assessmentDraftKey(relationshipId, "create")) : null);
    const draft = draftFrom(action === "edit" ? record : null);
    setForm({ action, link, record, storageKey, expectedRevision: record?.revision,
      draft: recovered ? { ...draft, ...recovered.draft } : draft,
      savedDraft: JSON.stringify(draft),
      reviewRequired: !!recovered,
      error: recovered ? "Recovered text from this tab. Check the current assessment before continuing." : "" });
  }
  const [localSaved, setLocalSaved] = useState(false);
  useEffect(() => {
    if (!form) return;
    if (!form.reviewRequired && JSON.stringify(form.draft) === form.savedDraft) {
      clearAssessmentDraft(form.storageKey); setLocalSaved(false);
    } else setLocalSaved(storeAssessmentDraft(form.storageKey, form));
  }, [form]);

  async function save(body, keepOpen = false) {
    if (pending.current || blocked || form.reviewRequired) return;
    pending.current = true; setBusy(true);
    const action = form.action;
    const path = ["create", "edit"].includes(action) ? "" : action === "evidence-remove" ? `/evidence/${form.link.id}/remove` : `/${action}`;
    try {
      const result = await authFetch(`${base}${path}`, { method: action === "edit" ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, ...(action === "create" ? { expectedAbsent: true } : { expectedRevision: form.expectedRevision }) }) }).then(readManagement);
      if (keepOpen && (!result?.assessment || !Number.isInteger(result.assessment.revision))) throw new Error("Save response could not be verified. Check the refreshed assessment.");
      clearAssessmentDraft(form.storageKey);
      if (["create", "edit"].includes(action)) clearAssessmentDraft(assessmentDraftKey(relationshipId, "create"));
      if (alive.current) {
        if (keepOpen) {
          const nextKey = assessmentDraftKey(relationshipId, "edit");
          setForm(f => ({ ...f, action: "edit", record: result.assessment, expectedRevision: result.assessment.revision,
            storageKey: nextKey, savedDraft: JSON.stringify(f.draft), error: "", reviewRequired: false }));
        } else setForm(null);
        setHistoryPage(0);
      }
    } catch (error) { if (alive.current) { setForm(f => ({ ...f, error: error.message, reviewRequired: true })); setHistoryPage(0); } }
    finally { pending.current = false; if (alive.current) { setBusy(false); reload(); } }
  }
  useEffect(() => {
    if (!form || !["create", "edit"].includes(form.action) || busy || blocked || form.reviewRequired || JSON.stringify(form.draft) === form.savedDraft) return undefined;
    const timer = setTimeout(() => {
      try { const body = assessmentPayload(form.action, form.draft, form.record); save(body, true); }
      catch { /* Incomplete or invalid fields remain in the local recovery draft. */ }
    }, 1000);
    return () => clearTimeout(timer);
    // save uses the exact form and revision represented by these dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, busy, blocked]);
  const buttons = actions => <div data-action-group="section" className={styles.actions}>{actions.map(action => data?.permissions?.[commands[action][1]] && <ActionButton editorBlocked={Boolean(form)} key={action} disabled={locked} className={approvalStyle(action, styles)} onClick={() => open(action)}><TravelActionIcon action={action} />{commands[action][0]}</ActionButton>)}</div>;
  const editorStep = form ? ["create", "edit"].includes(form.action) ? 1 : ["evidence", "evidence-remove"].includes(form.action) ? 2 : ["submit", "review", "return", "withdraw-submission"].includes(form.action) ? 3 : 4 : 0;
  const editor = form && <AssessmentEditor key={["create", "edit"].includes(form.action) ? "narrative" : form.action} form={form} setForm={setForm} projectId={projectId} authFetch={authFetch} refresh={refresh} localSaved={localSaved} busy={busy} blocked={blocked} reviewBlocked={reviewBlocked} onSave={body => save(body, ["create", "edit"].includes(form.action))} onDiscard={() => { clearAssessmentDraft(form.storageKey); setForm(null); reload(); }} onCancel={() => { if (!localSaved && JSON.stringify(form.draft) !== form.savedDraft && !confirmDiscardUnsavedChanges()) return; setForm(null); reload(); }} onReview={() => setForm(f => ({ ...f, record, expectedRevision: record?.revision, reviewRequired: false, error: "" }))} />;
  return <RecordCard as="div" variant="detail" viewing type="assessment" label={<> Organisation assessment </>} ref={detailRef}  data-record-inset="true" tabIndex={-1} style={{ scrollMarginTop: 16 }} className={layout.assessment}>
    <ReadState state={detail} onRetry={reload} retryLabel="Retry assessment" retryDisabled={busy} />
    {data && <section className={layout.overview} aria-label="Organisation assessment scope"><ReviewAttribution status={record?.state} submission={record?.currentSubmission} approval={record?.currentDecision} approvalLabel="Reviewed by" /><h3>{data.scope.organizationName} · {data.scope.organizationStatusLabel}</h3><p>Project: {data.scope.projectName} (#{data.scope.projectId}) · Relationship #{relationshipId}</p><p className={layout.outcome}>{decisionLabel(record?.currentDecision?.decision)}</p>{record && <span className={`${styles.statusBadge} ${styles[`status${record.state}`] || ""}`}>{record.state}{record.deleted && " · Deleted"}</span>}{!data.scopeAvailable && <p>This relationship or one of its owners is unavailable. Retained assessment information is read-only.</p>}<Issues issues={data.issues} /><Issues issues={record?.reviewIssues} />{record?.reviewRequired && <AttentionNotice>Review required. The retained outcome remains recorded; withdraw, revise and resubmit to reaffirm the decision.</AttentionNotice>}{record && <p>This relationship’s project, organisation and role are fixed by assessment history, including after deletion. Create another relationship for a different scope.</p>}</section>}
    <WorkflowIntro>Assess an organisation for its specific role in this project, select evidence and request independent review. Outcomes are informational; they do not certify due diligence, change the assigned role or grant funding.</WorkflowIntro>
    <WorkflowStep number={1} title="Prepare the assessment" description="Describe capacity, suitability for this role and material concerns. Drafts may be incomplete; all three narratives are needed before submission." keepOpen={editorStep === 1}>
      {!record && data && <p>No assessment has been recorded for this relationship. Reviews from other projects or roles do not apply here.</p>}
      {record && <><DetailsGrid className={layout.narrativeGrid}>{Object.entries(fields).map(([key, title]) => <div className={layout.narrativeTile} key={key}><dt>{title}</dt><dd>{record[key] || "Not set"}</dd></div>)}</DetailsGrid><p>Created <Attribution at={record.createdAt} actor={record.createdBy} /></p></>}{buttons(["create", "edit"])}{editorStep === 1 && editor}
    </WorkflowStep>
    <WorkflowStep number={2} title="Select supporting evidence" description="Link exact document versions from this project. Evidence is optional; an empty selection requires an explanation at review. Unavailable selected evidence blocks submission and review. Links are not inherited from the checklist." keepOpen={editorStep === 2}>
      {record?.evidenceSummary && <p>Across all active links: {record.evidenceSummary.activeLinks} linked · {record.evidenceSummary.includedInDecision} in decision · {record.evidenceSummary.lateLinks} late · {record.evidenceSummary.unavailableLinks} unavailable.</p>}
      {record && <><label><input type="checkbox" disabled={!!form || busy} checked={removed} onChange={e => { setRemoved(e.target.checked); setEvidencePage(0); }} />Include removed evidence</label><ReadState state={evidence} onRetry={reload} retryLabel="Retry evidence" retryDisabled={busy} />{evidence.data?.content.map(row => <RecordCard mode="static" className={layout.evidenceCard} key={row.id}><h4><DocumentLabel>{row.capturedName || `Document #${row.documentId} · Name unavailable`} · Version {row.versionNumber ?? "unknown"}</DocumentLabel></h4><p>{label(row.purpose)} · {row.associationActive ? "Active link" : "Removed link"} · {label(row.availability)}</p>{record.currentDecision && <p>{row.includedInCurrentDecision ? "Included in current review" : row.associationActive ? "Added after review — outside the decision basis" : "Outside current review"}</p>}<p>Current name: {row.currentName || "Unavailable"} · Status: {row.currentStatus || "Unknown"}</p><p>Linked <Attribution at={row.linkedAt} actor={row.linkedBy} /></p>{row.removedAt && <p>Removed <Attribution at={row.removedAt} actor={row.removedBy} /> · {row.removalReason}</p>}<RecordCardActions as="div" placement="section" className={styles.actions}><ActionButton disabled={!row.downloadEligible} onClick={async () => { setDownloadError(""); try { await downloadDocument(row.documentId, authFetch); } catch (error) { setDownloadError(error.message); } }}>Download document #{row.documentId} · {row.capturedName || row.currentName || "Name unavailable"}</ActionButton>{row.permissions?.canRemove && <ActionButton editorBlocked={Boolean(form)} disabled={locked || evidence.loading} onClick={() => open("evidence-remove", row)}>Remove evidence #{row.id} · {row.capturedName || row.currentName || "Name unavailable"}</ActionButton>}</RecordCardActions></RecordCard>)}{evidence.data && !evidence.data.content.length && <EmptyState>No evidence on this page.</EmptyState>}<Pagination data={evidence.data} page={evidencePage} setPage={setEvidencePage} label="assessment evidence" disabled={!!form || busy || evidence.loading} /></>}
      {downloadError && <ErrorState>{downloadError}</ErrorState>}{buttons(["evidence"])}{editorStep === 2 && editor}
    </WorkflowStep>
    <WorkflowStep number={3} title="Submit and decide independently" description="Submission freezes the assessment and selected evidence. An independent ADMIN or APPROVER with an active Employee identity reviews it. Creators, submitters and contributors cannot review, including through another account." keepOpen={editorStep === 3}>
      {record?.state === "SUBMITTED" && <p>Return or withdraw the submission before editing. Changed relationship context requires resubmission before review.</p>}<div className={layout.decisions}><Decision title="Current submission" value={record?.currentSubmission} /><Decision title="Current review" value={record?.currentDecision} /></div>{buttons(["submit", "review", "return", "withdraw-submission"])}{editorStep === 3 && editor}
    </WorkflowStep>
    <WorkflowStep number={4} title="Review and correct explicitly" description="Withdraw the recorded review before corrections, then resubmit for a new independent decision. Late evidence stays outside the reviewed basis. Deletion and restoration retain history and never reinstate a withdrawn review." keepOpen={editorStep === 4}>
      {buttons(["withdraw-review", "delete", "restore"])}{editorStep === 4 && editor}<RecordCardActions as="div" placement="section" className={styles.actions}>{[["/project", "Project details"], ["/documents", "Document checklist"], ["/risks", "Risks"], ["/results", "Results"], ["/follow-ups", "Follow-ups"]].map(([to, title]) => <Link key={to} to={to} onClick={e => { if (!confirmDiscardUnsavedChanges()) e.preventDefault(); }}>{title}</Link>)}</RecordCardActions>
    </WorkflowStep>
    <section className={layout.history} aria-label="Assessment history"><h3>Assessment history</h3><HistoryIntro>Newest first. Submissions, decisions, corrections and evidence changes remain attributed to their recorded actors.</HistoryIntro><ReadState state={history} onRetry={reload} retryLabel="Retry history" retryDisabled={busy} /><details ref={historyRef} tabIndex={-1} className={layout.disclosure} onToggle={event => { if (event.target === event.currentTarget) setHistoryOpen(event.currentTarget.open); }}><summary>Show assessment history</summary><HistoryTimeline>{history.data?.content.map(event => <SnapshotHistoryEntry key={event.id} event={event} title={label(event.action)} Snapshot={AssessmentSnapshot} />)}</HistoryTimeline><Pagination history data={history.data} page={historyPage} setPage={setHistoryPage} label="assessment history" disabled={history.loading || busy} /></details></section>
  </RecordCard>;
}
export default function OrganisationAssessment() {
  const { confirmDiscardUnsavedChanges } = useUnsavedChanges();
  const { relationshipId } = useParams();
  const { selectedProjectId, setSelectedProjectId, projects = [] } = useContext(ProjectContext);
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  const [scopeRefresh, setScopeRefresh] = useState(0);
  const scope = useManagementRead(authFetch, `${BASE_URL}/api/project-organizations/${relationshipId}/assessment`, scopeRefresh);
  const projectId = scope.data?.scope?.projectId;
  const sameProject = String(selectedProjectId) === String(projectId);
  const available = projects.some(p => String(p.id) === String(projectId));
  return <section data-page-shell="surface" className={`${styles.page} ${layout.page}`}><header className={layout.pageHeader}><h2>Organisation assessment</h2><div data-action-group="header"><ActionButton type="button" onClick={() => { if (confirmDiscardUnsavedChanges()) navigate("/project"); }}>Back to project</ActionButton></div></header><p>A recorded review of one organisation’s role in one project. This is separate from project assessment and has no organisation-wide approval.</p><ReadState state={scope} onRetry={() => setScopeRefresh(n => n + 1)} retryLabel="Retry organisation assessment" />
    {!sameProject && scope.data && <p>This assessment belongs to {scope.data.scope.projectName} (#{projectId}), not the selected project. {available ? <ActionButton onClick={() => setSelectedProjectId(String(projectId))}>Select this project to open assessment</ActionButton> : "Its project is unavailable in the selector; retained information follows below."}</p>}
    {scope.data && (sameProject || !available) && <OrganisationAssessmentPanel key={relationshipId} relationshipId={relationshipId} authFetch={authFetch} />}
  </section>;
}
