import { useReviewTarget, useReviewFocus } from "../../components/ProjectCloseout/CloseoutNavigation";
import useDateEditing from "../../hooks/useDateEditing";
import InlineStatus from "../../components/InlineStatus/InlineStatus";
import useHistoryReveal from "../../hooks/useHistoryReveal";
import PaginationControls from "../../components/PaginationControls/PaginationControls";
import DetailsGrid from "../../components/DetailsGrid/DetailsGrid";
import RecordMeta from "../../components/RecordMeta/RecordMeta";
import { ErrorState, LoadingState, EmptyState } from "../../components/ReadState/ReadState";
import FilterPanel from "../../components/FilterPanel/FilterPanel";
import RecordHeader from "../../components/RecordHeader/RecordHeader";
import RecordExcerpt from "../../components/RecordCard/RecordExcerpt";
import RecordCard, { RecordCardActions } from "../../components/RecordCard/RecordCard";
import GuidanceNote from "../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../components/ActionButton/ActionButton";
import RecordIcon from "../../components/RecordIcon/RecordIcon";
import useAutomaticRead from "../../hooks/useAutomaticRead";
import SearchableSelect from "../../components/SearchableSelect/SearchableSelect";
import { HistoryPagination, HistoryTimeline, SnapshotHistoryEntry } from "../../components/ActivityHistory/ActivityHistory";
import StepEditor from "../../components/StepEditor/StepEditor";
import { WorkflowIntro, WorkflowStep, HistoryIntro } from "../../components/Workflow/Workflow";
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ProjectContext } from "../../context/ProjectContext";
import { BASE_URL } from "../../config/api";
import { createAuthFetch } from "../../utils/http";
import { readDocumentError, uploadTimeLabel } from "../../utils/documentMetadata";
import useTransientMessage from "../../hooks/useTransientMessage";
import { useUnsavedChange, useUnsavedChanges } from "../../context/UnsavedChangesContext";
import { assessmentDraftKey, readAssessmentDraft, storeAssessmentDraft, clearAssessmentDraft } from "../OrganisationAssessment/assessmentDrafts";
import styles from "./Risks.module.scss";

const rating = value => ({ LOW: "Low", MEDIUM: "Medium", HIGH: "High" }[value] || "Not assessed");
const employeeName = person => person.displayName || [person.firstName, person.lastName].filter(Boolean).join(" ") || `Employee #${person.id} · Name unavailable`;
const buckets = { OVERDUE: "Overdue review", DUE_TODAY: "Review today", UPCOMING: "Upcoming review", CLOSED: "Closed", INACTIVE: "Inactive" };
const fields = ["title", "description", "ownerEmployeeId", "likelihood", "impact", "mitigationPlan", "reviewDate"];
const draftFrom = risk => Object.fromEntries(fields.map(key => [key, risk?.[key] ?? ""]));
function riskPayload(draft) {
  if (!draft.title.trim() || [...draft.title.trim()].length > 200 || [...draft.description.trim()].length > 4000 || [...draft.mitigationPlan.trim()].length > 4000 || !draft.ownerEmployeeId || !/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(draft.reviewDate)) return null;
  return { ...draft, title: draft.title.trim(), description: draft.description.trim() || null, mitigationPlan: draft.mitigationPlan.trim() || null, ownerEmployeeId: Number(draft.ownerEmployeeId), likelihood: draft.likelihood || null, impact: draft.impact || null };
}
const recoveryKey = (projectId, risk, action) => assessmentDraftKey(`risk-${projectId}-${risk?.id || "new"}`, action);
function RatingOptions({ filter = false }) {
  return <>{filter && <option value="">All ratings</option>}<option value={filter ? "UNASSESSED" : ""}>Not assessed</option>{["LOW", "MEDIUM", "HIGH"].map(value => <option key={value} value={value}>{rating(value)}</option>)}</>;
}
function Snapshot({ value }) {
  if (!value) return <p>No earlier record.</p>;
  return <DetailsGrid className={styles.snapshot}>
    <dt>Title</dt><dd>{value.title}</dd><dt>Description</dt><dd>{value.description || "—"}</dd>
    <dt>Owner</dt><dd>{value.ownerName} (#{value.ownerEmployeeId})</dd>
    <dt>Likelihood / impact</dt><dd>{rating(value.likelihood)} / {rating(value.impact)}</dd>
    <dt>Mitigation plan</dt><dd>{value.mitigationPlan || "—"}</dd><dt>Review date</dt><dd>{value.reviewDate}</dd>
    <dt>Status</dt><dd>{value.status}{value.isDeleted ? " · Deleted" : ""}</dd>
    <dt>Closure reason</dt><dd>{value.closureReason || "—"}</dd>
    {value.closedAt && <><dt>Closed</dt><dd>{uploadTimeLabel(value.closedAt)} · {value.closedBy?.username}</dd></>}
    {value.deletedAt && <><dt>Deleted</dt><dd>{uploadTimeLabel(value.deletedAt)}</dd></>}
  </DetailsGrid>;
}
function History({ risk, endpoint, authFetch, onClose }) {
  const historyRef = useHistoryReveal(risk);
  const [page, setPage] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError("");
    (async () => {
      try {
        const res = await authFetch(`${endpoint}/${risk.id}/history?page=${page}&size=20`, { signal: controller.signal });
        if (!res.ok) throw new Error(await readDocumentError(res, "Could not load risk history."));
        const result = await res.json();
        if (!Array.isArray(result.content)) throw new Error("Could not load risk history.");
        if (!controller.signal.aborted) setData(result);
      } catch (err) { if (!controller.signal.aborted) setError(err.message); }
    })();
    return () => controller.abort();
  }, [endpoint, authFetch, risk.id, page, attempt]);
  return <section ref={historyRef} tabIndex={-1} className={styles.panel} aria-label="Risk history"><h3>History: {risk.title}</h3><HistoryIntro>Review changes to the risk assessment, mitigation and closure decision. A scheduled review date alone does not prove a review occurred.</HistoryIntro>
    <span data-action-group="section"><ActionButton onClick={onClose}><RecordIcon type="close" />Close history</ActionButton></span>
    {error ? <ErrorState>{error} <ActionButton onClick={() => setAttempt(v => v + 1)}>Retry history</ActionButton></ErrorState> : !data && <LoadingState>Loading history…</LoadingState>}
    {data && <><HistoryTimeline>{data.content.map(event => <SnapshotHistoryEntry key={event.id} event={event} title={({ CREATE: "Created", UPDATE: "Details changed", CLOSE: "Closed", REOPEN: "Reopened", DELETE: "Deleted", RESTORE: "Restored" })[event.action] || event.action} Snapshot={Snapshot} />)}</HistoryTimeline>
      {!data.content.length && <EmptyState>No history on this page.</EmptyState>}
      <HistoryPagination page={page} totalPages={data?.totalPages} totalElements={data?.totalElements} onPage={setPage} disabled={!data} />
    </>}
  </section>;
}
function Editor({ editor, employees, busy, blocked, onDraft, onSave, onCancel, localSaved, onDiscard, dateEvents }) {
  const { risk, action, draft } = editor;
  const [error, setError] = useState("");
  const editing = action === "save";
  return <StepEditor saveMode={editing ? "automatic" : "manual"} title="Risk editor" description="Record the risk assessment, mitigation or selected risk decision. Review dates alone do not prove a review occurred." heading={<h3>{editing ? risk ? "Edit risk" : "New risk" : `${action[0].toUpperCase() + action.slice(1)} risk: ${risk.title}`}</h3>} footer={<><fieldset disabled={busy}><ActionButton type="submit" disabled={blocked}>{editing ? "Save risk" : "Confirm " + action}</ActionButton><ActionButton type="button" onClick={onDiscard}>Discard unfinished entries</ActionButton><ActionButton type="button" onClick={onCancel}><RecordIcon type="close" />Close editor</ActionButton></fieldset></>} className={styles.panel} aria-label="Risk editor" onSubmit={event => {
    event.preventDefault(); setError("");
    if (editing) {
      if (!draft.title.trim() || [...draft.title.trim()].length > 200 || [...draft.description.trim()].length > 4000 || [...draft.mitigationPlan.trim()].length > 4000 || !draft.ownerEmployeeId || !/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(draft.reviewDate)) {
        setError("Enter a title up to 200 characters, an owner and a valid review date. Description and mitigation plan may each contain up to 4,000 characters."); return;
      }
      onSave({ ...draft, title: draft.title.trim(), description: draft.description.trim() || null, mitigationPlan: draft.mitigationPlan.trim() || null, ownerEmployeeId: Number(draft.ownerEmployeeId), likelihood: draft.likelihood || null, impact: draft.impact || null });
    } else {
      if (["close", "reopen"].includes(action) && (!draft.reason?.trim() || [...draft.reason.trim()].length > 1000)) { setError("Enter a reason up to 1,000 characters."); return; }
      onSave(["close", "reopen"].includes(action) ? { reason: draft.reason.trim() } : {});
    }
  }}>

    {(busy || !(editing && editor.savedDraft === JSON.stringify(draft) && risk)) && <p role="status">{busy ? "Saving…" : localSaved ? "Unfinished work saved in this browser tab." : "Changes are not yet saved. Keep this page open."}</p>}
    <p>{editing ? "Valid risk details save automatically after a short pause. A title, owner and review date are required. Saving does not close the risk." : "Use the confirmation button to record this action; it is never automatic."} Unfinished entries are kept only in this tab, not on other devices, and are lost when the tab closes.</p>
    {editing && !riskPayload(draft) && <p>Automatic saving is waiting for a valid title, owner and review date, with description and mitigation no longer than 4,000 characters each.</p>}
    {editing && risk && !busy && !blocked && !editor.autoPaused && editor.confirmedRevision === risk.revision && editor.savedDraft === JSON.stringify(draft) && <InlineStatus tone="success">Saved</InlineStatus>}
    {risk && <p>Editing revision {risk.revision}.</p>}
    <fieldset disabled={busy}><legend className={styles.srOnly}>Risk details</legend>
      {editing ? <>
        <label>Title<input required value={draft.title} onChange={e => onDraft("title", e.target.value)} /></label>
        <label>Description (optional)<textarea rows={3} value={draft.description} onChange={e => onDraft("description", e.target.value)} /></label>
        <div className={styles.grid}>
          <label>Responsible employee<SearchableSelect required value={draft.ownerEmployeeId} onChange={e => onDraft("ownerEmployeeId", e.target.value)}><option value="">Select an employee</option>
            {risk && !employees.some(person => String(person.id) === String(risk.ownerEmployeeId)) && <option value={risk.ownerEmployeeId}>{risk.ownerName} (retained owner)</option>}
            {employees.map(person => <option key={person.id} value={person.id}>{employeeName(person)}</option>)}
          </SearchableSelect></label>
          <div>
            <label>Next review date
              <input required type="date" min="1000-01-01" max="9999-12-31" value={draft.reviewDate}
                {...dateEvents}
                onChange={e => onDraft("reviewDate", e.target.value)} aria-describedby="risk-date-help" />
            </label>
            <small id="risk-date-help">Leave this field to resume autosave, or choose Save risk.</small>
          </div>
          {["likelihood", "impact"].map(key => <label key={key}>{key === "likelihood" ? "Likelihood" : "Impact"}<SearchableSelect value={draft[key]} onChange={e => onDraft(key, e.target.value)}><RatingOptions /></SearchableSelect></label>)}
        </div>
        <label>Mitigation plan (optional)<textarea rows={4} value={draft.mitigationPlan} onChange={e => onDraft("mitigationPlan", e.target.value)} /></label>
      </> : ["close", "reopen"].includes(action) ? <label>Reason<textarea required rows={3} value={draft.reason || ""} onChange={e => onDraft("reason", e.target.value)} /></label> : <p>{action === "delete" ? "Delete this risk? Its history is retained. An administrator can restore it." : "Restore this risk with its previous open or closed status?"}</p>}
      {error && <ErrorState>{error}</ErrorState>}

    </fieldset>
  </StepEditor>;
}
function Register({ projectId, authFetch }) {
  const endpoint = `${BASE_URL}/api/projects/${projectId}/risks`;
  const target = useReviewTarget();
  const focusReview = useReviewFocus();
  const [filters, setFilters] = useState({ status: "ALL", deleted: false, overdue: false, ownerEmployeeId: "", likelihood: "", impact: "", reviewFrom: "", reviewTo: "" });
  const [page, setPage] = useState(target?.page || 0);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useTransientMessage("", value => value.startsWith("Risk saved."));
  const [employees, setEmployees] = useState([]);
  const [employeeError, setEmployeeError] = useState("");
  const [editor, setEditor] = useState(null);
  const { dateFocused, dateEvents, resetDateFocus } = useDateEditing();
  const [history, setHistory] = useState(null);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [latest, setLatest] = useState(null);
  const [localSaved, setLocalSaved] = useState(false);
  const { confirmDiscardUnsavedChanges } = useUnsavedChanges();
  useUnsavedChange(`risk-${projectId}`, !!editor && (busy || blocked || editor.savedDraft !== JSON.stringify(editor.draft)));
  useEffect(() => {
    if (!editor) return;
    if (!blocked && editor.savedDraft === JSON.stringify(editor.draft)) { clearAssessmentDraft(editor.storageKey); setLocalSaved(false); }
    else setLocalSaved(storeAssessmentDraft(editor.storageKey, { ...editor, reviewRequired: blocked }));
  }, [editor, blocked]);
  const alive = useRef(true), pending = useRef(false), readController = useRef(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; readController.current?.abort(); }; }, []);
  useAutomaticRead(React.useCallback(async (controller, background) => {
    if (!background) { setLoading(true); setError(""); }
    const query = new URLSearchParams({ status: filters.status, deleted: String(filters.deleted), overdue: String(filters.overdue), page: String(page), size: "20" });
    ["ownerEmployeeId", "likelihood", "impact", "reviewFrom", "reviewTo"].forEach(key => { if (filters[key]) query.set(key, filters[key]); });
    try {
      const res = await authFetch(`${endpoint}?${query}`, { signal: controller.signal });
      if (!res.ok) throw new Error(await readDocumentError(res, "Could not load risks."));
      const result = await res.json();
      if (!Array.isArray(result.content)) throw new Error("Could not load risks.");
      if (!controller.signal.aborted) {
        setError(""); setData(result);
        if (page > 0 && !result.content.length) setPage(Math.max(0, result.totalPages - 1));
      }
    } catch (err) { if (!controller.signal.aborted) { setData(null); setError(err.message); } }
    finally { if (!background && !controller.signal.aborted) setLoading(false); }
  }, [authFetch, endpoint, filters, page, attempt]), !!editor || busy || loading);
  useEffect(() => {
    const controller = new AbortController(); setEmployeeError("");
    (async () => {
      try {
        const res = await authFetch(`${BASE_URL}/api/employees/active`, { signal: controller.signal });
        if (!res.ok) throw new Error(await readDocumentError(res, "Could not load employees."));
        const result = await res.json();
        if (!Array.isArray(result)) throw new Error("Could not load employees.");
        if (!controller.signal.aborted) setEmployees(result);
      } catch (err) { if (!controller.signal.aborted) setEmployeeError(err.message); }
    })();
    return () => controller.abort();
  }, [authFetch, attempt]);
  const changeFilter = (key, value) => {
    setPage(0); setFilters(old => ({ ...old, [key]: value, ...((key === "status" && value !== "OPEN") || (key === "deleted" && value) ? { overdue: false } : {}) }));
  };
  const openEditor = (risk, action, recover = true) => {
    resetDateFocus();
    const storageKey = recoveryKey(projectId, risk, action);
    const saved = recover && readAssessmentDraft(storageKey);
    const draft = action === "save" ? draftFrom(risk) : { reason: "" };
    setEditor({ risk, action, storageKey, draft: saved ? { ...draft, ...saved.draft } : draft, savedDraft: JSON.stringify(draft) });
    setBlocked(!!saved); setLatest(null);
    setNotice(saved ? "Recovered unfinished entries. Compare the current record before saving; an earlier request may already have succeeded." : "");
  };
  const cancelEditor = () => {
    if (!localSaved && editor.savedDraft !== JSON.stringify(editor.draft) && !confirmDiscardUnsavedChanges()) return;
    readController.current?.abort(); setEditor(null); setBlocked(false); setLatest(null); setNotice(""); setAttempt(v => v + 1);
  };
  const mutate = async values => {
    if (pending.current || blocked || !editor) return;
    pending.current = true; setBusy(true); setNotice(""); setLatest(null);
    const { risk, action } = editor;
    let url = risk ? `${endpoint}/${risk.id}` : endpoint;
    let method = risk ? "PUT" : "POST";
    let body = risk ? { ...values, expectedRevision: risk.revision } : values;
    if (action === "delete") { method = "DELETE"; url += `?expectedRevision=${risk.revision}`; }
    else if (["close", "reopen", "restore"].includes(action)) { url += "/" + action; method = action === "restore" ? "PUT" : "POST"; }
    try {
      const res = await authFetch(url, { method, ...(method === "DELETE" ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
      if (!res.ok) {
        const err = new Error(await readDocumentError(res, "Could not save risk.")); err.status = res.status; throw err;
      }
      if (action === "save") {
        const saved = await res.json();
        if (!saved?.id || !Number.isInteger(saved.revision) || (risk && saved.id !== risk.id)) throw new Error("Save response could not be verified.");
        clearAssessmentDraft(editor.storageKey);
        if (alive.current) setEditor({ ...editor, risk: saved, storageKey: recoveryKey(projectId, saved, action), savedDraft: JSON.stringify(editor.draft), confirmedRevision: saved.revision, autoPaused: false });
      } else {
        clearAssessmentDraft(editor.storageKey);
        if (alive.current) setEditor(null);
      }
      if (alive.current) { setHistory(null); setNotice("Risk saved. Check the filters if it no longer appears."); setAttempt(v => v + 1); }
    } catch (err) {
      if (alive.current) {
        setEditor(old => ({ ...old, autoPaused: true }));
        const uncertain = !err.status || err.status >= 500;
        setBlocked(err.status === 409 || err.status === 403 || err.status === 404 || uncertain);
        const mustRefresh = [403, 404, 409].includes(err.status) || uncertain;
        setNotice(`${err.message} ${uncertain ? "The outcome is uncertain. " : ""}${risk && mustRefresh ? "Your draft and original revision are retained. Load the latest risk before retrying." : !risk && uncertain ? "Review the register before creating again to avoid a duplicate." : "Your draft is retained. Correct the fields and try again."} No change was automatically retried.`);
      }
    } finally { pending.current = false; if (alive.current) setBusy(false); }
  };
  useEffect(() => {
    if (dateFocused || !editor || editor.action !== "save" || editor.autoPaused || blocked || busy || editor.savedDraft === JSON.stringify(editor.draft)) return undefined;
    const values = riskPayload(editor.draft);
    if (!values) return undefined;
    const timer = setTimeout(() => mutate(values), 1000);
    return () => clearTimeout(timer);
    // The timer uses the draft and revision represented by editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, blocked, busy, dateFocused]);
  const loadLatest = async () => {
    if (pending.current) return;
    const controller = new AbortController(); readController.current?.abort(); readController.current = controller; setBusy(true);
    try {
      const res = await authFetch(`${endpoint}/${editor.risk.id}`, { signal: controller.signal });
      if (!res.ok) throw new Error(await readDocumentError(res, "Could not load the latest risk."));
      const value = await res.json();
      if (!controller.signal.aborted) setLatest(value);
    } catch (err) { if (!controller.signal.aborted) setNotice(err.message + " Your draft is retained."); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  };
  const locked = busy || !!editor;
  return <>
    <div data-action-group="section" className={styles.actions}>{(error || employeeError || blocked) && <ActionButton className={styles.secondaryAction} disabled={busy || loading} onClick={() => setAttempt(v => v + 1)}>Retry register</ActionButton>}{data?.canCreate && <ActionButton editorBlocked={Boolean(editor)} className={styles.primaryAction} disabled={locked || loading} onClick={() => openEditor(null, "save")}>New risk</ActionButton>}</div>
    <FilterPanel as="div" title="Filter risks" guidance={<>Narrow risks by status, owner, likelihood, impact or review date range. Overdue reviews only limits the list to overdue reviews; Deleted risks only shows retained deleted records. Filtering does not reassign owners or change risk ratings.</>} className={styles.filters}>
      <label>Status<select value={filters.status} disabled={locked} onChange={e => changeFilter("status", e.target.value)}><option value="ALL">All statuses</option><option value="OPEN">Open</option><option value="CLOSED">Closed</option></select></label>
      <label>Owner filter<SearchableSelect value={filters.ownerEmployeeId} disabled={locked} onChange={e => changeFilter("ownerEmployeeId", e.target.value)}><option value="">All owners</option>
        {employees.map(person => <option key={person.id} value={person.id}>{employeeName(person)}</option>)}
        {data?.content.filter((risk, index, rows) => !employees.some(person => String(person.id) === String(risk.ownerEmployeeId)) && rows.findIndex(other => other.ownerEmployeeId === risk.ownerEmployeeId) === index).map(risk => <option key={risk.ownerEmployeeId} value={risk.ownerEmployeeId}>{risk.ownerName} (retained owner)</option>)}
      </SearchableSelect></label>
      {["likelihood", "impact"].map(key => <label key={key}>{key === "likelihood" ? "Likelihood filter" : "Impact filter"}<SearchableSelect value={filters[key]} disabled={locked} onChange={e => changeFilter(key, e.target.value)}><RatingOptions filter /></SearchableSelect></label>)}
      <label>Review from<input type="date" min="1000-01-01" max="9999-12-31" value={filters.reviewFrom} disabled={locked} onChange={e => changeFilter("reviewFrom", e.target.value)} /></label>
      <label>Review through<input type="date" min="1000-01-01" max="9999-12-31" value={filters.reviewTo} disabled={locked} onChange={e => changeFilter("reviewTo", e.target.value)} /></label>
      <label><input type="checkbox" checked={filters.overdue} disabled={locked || filters.status !== "OPEN" || filters.deleted} onChange={e => changeFilter("overdue", e.target.checked)} /> Overdue reviews only</label>
      <label><input type="checkbox" checked={filters.deleted} disabled={locked} onChange={e => changeFilter("deleted", e.target.checked)} /> Deleted risks only</label>
    </FilterPanel>
    {loading && !data && <LoadingState>Loading risks…</LoadingState>}{error && <ErrorState>{error}</ErrorState>}{employeeError && <ErrorState>{employeeError} Use Retry register to retry.</ErrorState>}
    {notice && <p role={blocked ? "alert" : "status"}>{notice}</p>}
    {editor && <>
      <Editor dateEvents={dateEvents} key={editor.action} editor={editor} employees={employees} busy={busy} blocked={blocked} onDraft={(key, value) => setEditor(old => ({ ...old, autoPaused: false, draft: { ...old.draft, [key]: value } }))} onSave={mutate} onCancel={cancelEditor} localSaved={localSaved} onDiscard={() => { if (window.confirm("Discard unfinished entries? Changes already saved to the project will remain.")) { clearAssessmentDraft(editor.storageKey); setEditor(null); setBlocked(false); setLatest(null); setNotice(""); setAttempt(v => v + 1); } }} />
      {blocked && editor.risk && <ActionButton disabled={busy} onClick={loadLatest}>Load latest risk for comparison</ActionButton>}
      {blocked && !editor.risk && <p>Refresh the register and check all statuses and filters for an existing record before creating again. Close the editor to change filters; your unfinished entries stay in this tab.</p>}
      {blocked && !editor.risk && <ActionButton disabled={busy || loading} onClick={() => { if (window.confirm("Have you checked the register and confirmed this risk was not already created?")) { setBlocked(false); setEditor(old => ({ ...old, autoPaused: true })); setNotice("Draft retained. Choose Save risk to create it after checking for duplicates."); } }}>I checked the register; enable manual save</ActionButton>}
      {latest && <section className={styles.panel} aria-label="Latest risk"><h3>Latest record · Revision {latest.revision}</h3><Snapshot value={latest} />
        <p>Your draft above is unchanged. Replacing it discards your unsaved fields and reason.</p>
        <ActionButton disabled={busy || !latest.permissions?.[({ save: "canEdit", close: "canClose", reopen: "canReopen", delete: "canDelete", restore: "canRestore" })[editor.action]]} onClick={() => { clearAssessmentDraft(editor.storageKey); openEditor(latest, editor.action, false); }}>Replace draft with latest record</ActionButton>
        {editor.action === "save" && <ActionButton disabled={busy || !latest.permissions?.canEdit} onClick={() => { setEditor(old => ({ ...old, risk: latest, autoPaused: true })); setBlocked(false); setLatest(null); setNotice("Draft retained against the latest revision. Review your fields, then choose Save risk."); }}>Keep my draft after comparison</ActionButton>}
      </section>}
    </>}
    {data && <>
      <p className={styles.muted}>Business date: {data.today} · {data.businessTimezone}. Review dates are the next planned review, not evidence that a review took place.</p>
      {data.projectDeleted && <p>This project is inactive. Its risks and history are read-only.</p>}
      {!loading && !data.content.length && <EmptyState>No risks match these filters.</EmptyState>}
      <ul className={styles.list}>{data.content.map(risk => <RecordCard ref={target?.record === String(risk.id) ? focusReview : undefined} as="li" type="record" label={<> Risk </>}  data-mobile-tile={risk.title} key={risk.id}>
        <RecordHeader as="div" className={styles.heading}><h3>{risk.title}</h3><span>{buckets[risk.reviewBucket] || risk.reviewBucket}{risk.isDeleted ? " · Deleted" : ""}</span></RecordHeader>
        <RecordMeta>{risk.ownerName}{risk.ownerInactive ? " (inactive employee)" : ""} · Review {risk.reviewDate} · {risk.status === "CLOSED" ? "Closed" : "Open"}</RecordMeta>
        <p>Likelihood: {rating(risk.likelihood)} · Impact: {rating(risk.impact)}</p>
        <div data-risk-preview=""><RecordExcerpt text={risk.description} /><RecordExcerpt text={risk.mitigationPlan} label="Mitigation" /></div>
        <details data-risk-workflow=""><summary>Risk details and workflow</summary>
        <WorkflowIntro>Identify the risk, assess its likelihood and impact, and maintain a mitigation plan. Revisit the assessment as circumstances change; close or reopen it with an explicit decision.</WorkflowIntro><WorkflowStep number={1} title="Identify and assess" description="Describe what could go wrong, assign an owner and assess likelihood and impact. Use Edit risk to revise the assessment.">
        {risk.description && <p className={styles.text}>{risk.description}</p>}
        </WorkflowStep><WorkflowStep number={2} title="Mitigate and review" description="Maintain the mitigation plan and next review date. Review progress with the owner and update the record; a due date is a reminder, not a completed review."><p>Next review: {risk.reviewDate}</p>{risk.mitigationPlan && <p className={styles.text}><strong>Mitigation: </strong>{risk.mitigationPlan}</p>}
        </WorkflowStep><WorkflowStep number={3} title="Close or reopen the risk" description="Close with a reason when further monitoring is no longer required. Reopen if circumstances change; the decision history remains available.">{risk.closureReason && <p className={styles.text}><strong>Closure reason: </strong>{risk.closureReason}</p>}
        </WorkflowStep><details><summary>Attribution</summary><p>Created by {risk.createdBy?.username} · {uploadTimeLabel(risk.createdAt)}</p><p>Last changed by {risk.updatedBy?.username} · {uploadTimeLabel(risk.updatedAt)}</p></details>
        </details>
        <RecordCardActions as="div" placement="section" className={styles.actions}>
          {[["canEdit", "save", "Edit risk"], ["canClose", "close", "Close risk"], ["canReopen", "reopen", "Reopen risk"], ["canDelete", "delete", "Delete risk"], ["canRestore", "restore", "Restore risk"]].map(([permission, action, label]) => risk.permissions?.[permission] && <ActionButton editorBlocked={Boolean(editor)} key={action} disabled={locked || loading} onClick={() => openEditor(risk, action)}>{label}</ActionButton>)}
          <ActionButton disabled={busy} onClick={() => setHistory({ ...risk })}>View history</ActionButton>
        </RecordCardActions>
      </RecordCard>)}</ul>
      <PaginationControls page={page} totalPages={data.totalPages} totalElements={data.totalElements} onPage={setPage} countLabel="risks" editorBlocked={Boolean(editor)} disabled={locked || loading} />
    </>}
    {history && <History key={history.id} risk={history} endpoint={endpoint} authFetch={authFetch} onClose={() => setHistory(null)} />}
  </>;
}
export default function Risks() {
  const { selectedProjectId } = useContext(ProjectContext);
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  return <section data-page-shell="surface" className={styles.page}><h2>Project risks</h2><GuidanceNote>Record risks, responsible people, mitigation plans and review dates. Likelihood and impact are separate assessments; no combined score is calculated.</GuidanceNote>
    {selectedProjectId ? <Register key={selectedProjectId} projectId={selectedProjectId} authFetch={authFetch} /> : <p>Select a project to see its risk register.</p>}
  </section>;
}
