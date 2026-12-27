import { useReviewTarget, useReviewFocus } from "../../components/ProjectCloseout/CloseoutNavigation";
import useDateEditing, { isDateField } from "../../hooks/useDateEditing";
import PaginationControls from "../../components/PaginationControls/PaginationControls";
import StepEditor from "../../components/StepEditor/StepEditor";
import RecordMeta from "../../components/RecordMeta/RecordMeta";
import { ErrorState, LoadingState, EmptyState } from "../../components/ReadState/ReadState";
import FilterPanel from "../../components/FilterPanel/FilterPanel";
import RecordHeader from "../../components/RecordHeader/RecordHeader";
import ExpandableRecordCard from "../../components/RecordCard/ExpandableRecordCard";
import { RecordCardActions } from "../../components/RecordCard/RecordCard";
import GuidanceNote from "../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../components/ActionButton/ActionButton";
import RecordIcon from "../../components/RecordIcon/RecordIcon";
import { useOpenEditor } from "../../context/OpenEditorContext";
import SearchableSelect from "../../components/SearchableSelect/SearchableSelect";
import AutosaveStatus from "../../components/ProjectClassification/AutosaveStatus";
import { notifySuccess } from "../../utils/successNotifications";
import useTransientMessage from "../../hooks/useTransientMessage";
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ProjectContext } from "../../context/ProjectContext";
import { BASE_URL } from "../../config/api";
import { createAuthFetch } from "../../utils/http";
import { readDocumentError } from "../../utils/documentMetadata";
import { canExportFollowUp, downloadFollowUpCalendar } from "../../utils/followUpCalendar";
import styles from "./FollowUps.module.scss";
import FollowUpDetails from "./FollowUpDetails";
import EmployeeFilter from "./EmployeeFilter";
import { workflowLabels, workflowLabel, boardColumns, moveCommand } from "./workflow";
import { useUnsavedChange, useUnsavedChanges } from "../../context/UnsavedChangesContext";

const buckets = { OVERDUE: "Overdue", DUE_TODAY: "Due today", UPCOMING: "Upcoming", LATER: "Later", COMPLETED: "Completed", INACTIVE: "Inactive" };
const employeeName = (person) => person.displayName || [person.firstName, person.lastName].filter(Boolean).join(" ") || `Employee #${person.id} · Name unavailable`;
function draftKey(projectId, taskId) {
  try {
    const claims = JSON.parse(atob(localStorage.getItem("authToken").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return claims.sub ? `follow-up-draft:${encodeURIComponent(claims.sub)}:${projectId}:${taskId || "new"}` : null;
  } catch { return null; }
}
function clearDraft(key) { try { if (key) sessionStorage.removeItem(key); } catch { /* Storage can be unavailable. */ } }
const taskValues = task => ({ title: task?.title?.trim() || "", description: task?.description?.trim() || null, dueDate: task?.dueDate || "", assigneeEmployeeId: Number(task?.assignee?.employeeId || 0) });
function CompletionForm({ task, busy, blocked, onSave, onCancel }) {
  const [note, setNote] = useState("");
  const formRef = useRef(null);
  const noteRef = useRef(null);
  useOpenEditor(formRef, true, "Complete follow-up");
  useUnsavedChange(`follow-up-completion-${task.id}`, !!note.trim());
  useEffect(() => {
    noteRef.current?.focus({ preventScroll: true });
    formRef.current?.scrollIntoView?.({ block: "start" });
  }, []);

  return <StepEditor nativeFormRef={formRef} className={styles.form} title="Complete follow-up"
    description={`Record how you resolved “${task.title}”. Your note stays in history if the follow-up is reopened.`}
    busy={busy} onSubmit={event => {
      event.preventDefault();
      if (!busy && !blocked) onSave(note.trim() ? { completionNote: note.trim() } : {});
    }}
    actions={<ActionButton type="submit" disabled={busy || blocked}>Confirm completion</ActionButton>}
    onClose={() => { if (!note.trim() || window.confirm("Discard your unsaved completion note?")) onCancel(); }}>
    <label>Completion note (optional)
      <textarea ref={noteRef} rows={3} maxLength={2000} value={note} onChange={event => setNote(event.target.value)} />
    </label>
  </StepEditor>;
}

function TaskForm({ task, projectId, employees, busy, onSave, onCancel, blocked = false }) {
  const formRef = useRef(null);
  useOpenEditor(formRef, true, task ? "Edit follow-up" : "New follow-up");
  const titleRef = useRef(null);
  useEffect(() => {
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    titleRef.current?.focus({ preventScroll: true });
    formRef.current?.scrollIntoView?.({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }, []);
  const key = draftKey(task?.projectId || projectId, task?.id);
  const [recovered] = useState(() => {
    try { return key ? JSON.parse(sessionStorage.getItem(key)) : null; } catch { return null; }
  });
  const [reviewed, setReviewed] = useState(!recovered);
  const [stored, setStored] = useState(false);
  const [title, setTitle] = useState(recovered?.title ?? task?.title ?? "");
  const [description, setDescription] = useState(recovered?.description ?? task?.description ?? "");
  const [date, setDate] = useState(recovered?.date ?? task?.dueDate ?? "");
  const [assignee, setAssignee] = useState(recovered?.assignee ?? String(task?.assignee?.employeeId || ""));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(() => task ? JSON.stringify(taskValues(task)) : null);
  const values = { title: title.trim(), description: description.trim() || null, dueDate: date, assigneeEmployeeId: Number(assignee) };
  const signature = JSON.stringify(values);
  const dirty = signature !== saved;
  const valid = !!values.title && [...values.title].length <= 200 && [...(values.description || "")].length <= 4000 && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= "1000-01-01" && date <= "9999-12-31" && Number.isSafeInteger(values.assigneeEmployeeId) && values.assigneeEmployeeId > 0;
  const running = useRef(false);
  const latest = useRef(null);
  latest.current = { busy, blocked, reviewed, dirty, valid, signature, values, onSave };
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useUnsavedChange(`follow-up-editor-${projectId}`, dirty || busy);
  const { dateFocused, dateEvents } = useDateEditing();
  const flush = useCallback(async (manual = false) => {
    const current = latest.current;
    if (running.current || current.busy || current.blocked || !current.reviewed || !current.valid) return;
    if (!current.dirty) {
      if (manual) notifySuccess("All follow-up changes are already saved.");
      return;
    }
    running.current = true;
    setError("");
    try {
      const result = await current.onSave(current.values);
      if (result && active.current) setSaved(current.signature);
    } finally { running.current = false; }
  }, []);
  useEffect(() => {
    if (dateFocused || !dirty || !valid || busy || blocked || !reviewed) return;
    const timer = setTimeout(flush, 1000);
    return () => clearTimeout(timer);
  }, [dateFocused, signature, dirty, valid, busy, blocked, reviewed, flush]);
  useEffect(() => {
    try {
      if (!key) { setStored(false); return; }
      if (!dirty) { clearDraft(key); setStored(false); return; }
      sessionStorage.setItem(key, JSON.stringify({ title, description, date, assignee }));
      setStored(true);
    } catch { setStored(false); }
  }, [key, title, description, date, assignee, dirty, saved]);
  return <StepEditor nativeFormRef={formRef} title={<>{task ? "Edit follow-up" : "New follow-up"}</>} description="Record the task, deadline and responsible employee. Saving these details does not complete the task or approve linked records." heading={<h3>{task ? "Edit follow-up" : "New follow-up"}</h3>} saveMode="automatic" footer={<><ActionButton disabled={busy || blocked || !reviewed} type="submit">{busy ? "Saving follow-up…" : "Save follow-up"}</ActionButton><ActionButton disabled={busy} type="button" onClick={() => { if (window.confirm("Discard these unfinished follow-up entries?")) { clearDraft(key); onCancel(); } }}>Discard unfinished entries</ActionButton><ActionButton disabled={busy} type="button" onClick={onCancel}><RecordIcon type="close" />Close editor</ActionButton></>}  className={styles.form} onBlur={event => { if (!isDateField(event.relatedTarget) && event.target.matches("input, textarea, select") && event.relatedTarget?.tagName !== "BUTTON") flush(); }} onSubmit={(event) => {
    event.preventDefault();
    if (!valid) { setError("Enter a title (up to 200 characters), deadline and responsible employee. Description may contain up to 4,000 characters."); return; }
    flush(true);
  }}>

    <GuidanceNote className={styles.muted}>Details save automatically after a short pause or when you leave a field. A new follow-up is created once its title, deadline and responsible employee are filled in. A corner notification confirms when your changes are saved.</GuidanceNote>
    <div className={styles.saveFeedback}><AutosaveStatus save={{ message: busy ? "Saving…" : blocked ? "Automatic saving paused. Review the message below before saving again." : !dirty ? "" : !reviewed ? "Check the restored draft before saving." : valid ? "Changes waiting to save…" : "Complete the required fields to save." }} /></div>
    <p className={`${styles.muted} ${styles.draftHint}`}>{dirty && !stored ? "Keep this page open until your changes are saved; tab recovery is unavailable." : "Unfinished entries are also kept in this tab until saved. Closing the tab removes these drafts."}</p>
    {!reviewed && <div className={styles.recovery}><p>Unfinished entries have been restored. Check the current task and board before saving; an earlier save may already have succeeded.</p><label><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} /> I have checked the current records</label></div>}
    <label>Title<input ref={titleRef} required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
    <label>Description (optional)<textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
    <div className={styles.grid}>
      <label>Deadline<input {...dateEvents} required type="date" min="1000-01-01" max="9999-12-31" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label>Responsible employee<SearchableSelect required value={assignee} onChange={(e) => setAssignee(e.target.value)}><option value="">Select an employee</option>{task?.assignee && !employees.some((p) => p.id === task.assignee.employeeId) && <option value={task.assignee.employeeId}>{task.assignee.displayName} (retained assignment)</option>}{employees.map((p) => <option key={p.id} value={p.id}>{employeeName(p)}</option>)}</SearchableSelect></label>
    </div>
    {error && <ErrorState>{error}</ErrorState>}

  </StepEditor>;
}
function Queue({ mode, projectId, authFetch, scopeControls }) {
  const target = useReviewTarget();
  const focusReview = useReviewFocus();
  const [filters, setFilters] = useState({ status: "ALL", due: "", deleted: false, dueFrom: "", dueTo: "", assigneeEmployeeId: "" });
  const [view, setView] = useState(() => target?.record || localStorage.getItem("follow-up-view") === "list" ? "list" : "board");
  const [dragged, setDragged] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const dragSource = useRef(null);
  const [supported, setSupported] = useState(false);
  const [columns, setColumns] = useState(null);
  const [columnPages, setColumnPages] = useState({ TODO: 0, IN_PROGRESS: 0, DONE: 0 });
  const [retry, setRetry] = useState(null);
  const [freshTask, setFreshTask] = useState(null);
  const { confirmDiscardUnsavedChanges } = useUnsavedChanges();
  const [page, setPage] = useState(target?.page || 0);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useTransientMessage("", value => value.startsWith("Follow-up updated."));
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [employeeError, setEmployeeError] = useState("");
  const alive = useRef(true);
  const pending = useRef(false);
  const readController = useRef(null);
  const loadedScope = useRef(null);
  const pauseRefresh = useRef(false);
  pauseRefresh.current = !!form || !!retry || !!dragged;
  useUnsavedChange(`follow-up-${mode}-${projectId}`, busy || !!retry);
  const board = view === "board" && supported && !filters.deleted && data?.projectDeleted !== true;
  const endpoint = mode === "mine" ? `${BASE_URL}/api/follow-ups/mine` : `${BASE_URL}/api/projects/${projectId}/follow-ups`;
  const refresh = () => setRevision((v) => v + 1);
  useEffect(() => {
    alive.current = true;
    const update = () => { if (!pending.current && !pauseRefresh.current && document.visibilityState !== "hidden") setRevision((v) => v + 1); };
    window.addEventListener("focus", update);
    window.addEventListener("online", update);
    document.addEventListener("visibilitychange", update);
    const timer = setInterval(update, 60000);
    return () => { alive.current = false; window.removeEventListener("focus", update); window.removeEventListener("online", update); document.removeEventListener("visibilitychange", update); clearInterval(timer); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    readController.current = controller;
    const scope = JSON.stringify([endpoint, filters, mode, page, board, columnPages]);
    const background = loadedScope.current === scope;
    setLoading(!background); setError("");
    const query = new URLSearchParams({ status: board ? "ALL" : filters.status, page: String(page), size: "20" });
    if (mode === "project") query.set("deleted", String(filters.deleted));
    ["dueFrom", "dueTo", ...(board ? [] : ["due"]), ...(mode === "project" ? ["assigneeEmployeeId"] : [])].forEach(key => { if (filters[key]) query.set(key, filters[key]); });
    const read = async url => {
      const res = await authFetch(url, { signal: controller.signal, cache: "no-store" });
      if (!res.ok) throw new Error(await readDocumentError(res, "Could not load follow-ups."));
      const result = await res.json();
      if (!Array.isArray(result.content)) throw new Error("Could not load follow-ups.");
      return result;
    };
    (async () => {
      try {
        if (board) {
          const states = Object.keys(workflowLabels);
          const fetchColumns = () => Promise.all(states.map(state => { const q = new URLSearchParams(query); q.set("workflowState", state); q.set("page", columnPages[state]); return read(`${endpoint}?${q}`); }));
          let results = await fetchColumns();
          // One bounded retry when reads cross the server's business-day boundary.
          if (new Set(results.map(r => `${r.today}/${r.upcomingThrough}/${r.businessTimezone}`)).size > 1) results = await fetchColumns();
          if (new Set(results.map(r => `${r.today}/${r.upcomingThrough}/${r.businessTimezone}`)).size > 1) throw new Error("The business date changed while loading. Refresh the board.");
          if (!controller.signal.aborted) {
            if (results.some(r => r.workflowSupported !== true)) { setSupported(false); setView("list"); return; }
            loadedScope.current = scope;
            setColumns(Object.fromEntries(states.map((state, i) => [state, results[i]])));
            setData(results[0]);
            const corrected = { ...columnPages };
            states.forEach((state, i) => { if (corrected[state] > 0 && !results[i].content.length) corrected[state] = Math.max(0, results[i].totalPages - 1); });
            if (states.some(state => corrected[state] !== columnPages[state])) setColumnPages(corrected);
          }
        } else {
          const result = await read(`${endpoint}?${query}`);
          if (!controller.signal.aborted) { loadedScope.current = scope; setSupported(result.workflowSupported === true); if (page > 0 && !result.content.length) setPage(Math.max(0, result.totalPages - 1)); setData(result); }
        }
      } catch (err) { if (!controller.signal.aborted) { if (!background) { setColumns(null); setData(null); } setError(`${err.message} ${background ? "Showing the last loaded tasks. " : ""}Automatic refresh will try again.`); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [authFetch, endpoint, filters, mode, page, revision, board, columnPages]);
  useEffect(() => {
    if (!retry?.task) { setFreshTask(null); return; }
    const controller = new AbortController(); setFreshTask(null);
    authFetch(`${BASE_URL}/api/projects/${retry.task.projectId}/follow-ups/${retry.task.id}`, { signal: controller.signal, cache: "no-store" })
      .then(async res => { if (!res.ok) throw new Error(await readDocumentError(res, "Could not refresh task.")); return res.json(); })
      .then(task => { if (!controller.signal.aborted) setFreshTask(task); })
      .catch(err => { if (!controller.signal.aborted) setNotice(err.message); });
    return () => controller.abort();
  }, [authFetch, retry, revision, setNotice]);
  const hasForm = !!form;
  useEffect(() => {
    if (!hasForm && !(supported && mode === "project")) return;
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
  }, [authFetch, hasForm, mode, supported]);
  const changeFilter = (key, value) => {
    if (form || retry) return;
    setPage(0); setForm(null); setRetry(null); setColumnPages({ TODO: 0, IN_PROGRESS: 0, DONE: 0 });
    setFilters((old) => ({ ...old, [key]: value, ...((key === "status" && value !== "OPEN") || (key === "deleted" && value) ? { due: "" } : {}) }));
  };
  const mutate = async (task, action, values) => {
    if (pending.current || loading) return;
    readController.current?.abort();
    pending.current = true; setBusy(true); setError(""); setNotice("");
    const root = `${BASE_URL}/api/projects/${task?.projectId || projectId}/follow-ups`;
    let url = task ? `${root}/${task.id}` : root;
    let method = task ? "PUT" : "POST";
    let body = task ? { ...values, expectedRevision: task.revision } : values;
    if (action === "delete") { method = "DELETE"; url += `?expectedRevision=${task.revision}`; }
    else if (action === "progress") { url += "/progress"; method = "POST"; body = { expectedRevision: task.revision, target: values.target }; }
    else if (["complete", "reopen", "restore"].includes(action)) { url += `/${action}`; method = action === "restore" ? "PUT" : "POST"; }
    try {
      const res = await authFetch(url, { method, silentSuccess: action === "save", ...(method === "DELETE" ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
      if (!res.ok) throw new Error(await readDocumentError(res, "Could not save follow-up."));
      if (action === "save") {
        const savedTask = await res.json();
        if (!savedTask?.id || !Number.isSafeInteger(savedTask.revision) || savedTask.projectId !== (task?.projectId || projectId) || (task && savedTask.id !== task.id)) throw new Error("The save response could not be confirmed.");
        if (alive.current) {
          if (!task) clearDraft(draftKey(projectId, null));
          setForm(current => current ? { ...current, task: savedTask } : current);
          setRetry(null);
          notifySuccess("Follow-up changes saved.");
        }
        return savedTask;
      }
      if (alive.current) { setForm(null); setRetry(null); setNotice("Follow-up updated. Check the current filters if it no longer appears in this list."); }
    } catch (err) {
      if (alive.current) { setRetry({ task, action, values }); setNotice(`${err.message} The list is being refreshed. Review it before trying again${task ? "; no change was automatically retried." : " to avoid creating a duplicate task."}`); }
    } finally { pending.current = false; if (alive.current) { setBusy(false); refresh(); } }
  };
  // Share the synchronous write lock with autosaves and workflow actions.
  const attachmentOperation = async operation => {
    if (pending.current || loading || form || retry) throw new Error("Finish the current task action before changing attachments.");
    pending.current = true; setBusy(true); readController.current?.abort();
    try {
      const saved = await operation();
      if (alive.current && saved) {
        const replace = row => row.id === saved.id && row.projectId === saved.projectId ? saved : row;
        setData(value => value ? { ...value, content: value.content.map(replace) } : value);
        setColumns(value => value ? Object.fromEntries(Object.entries(value).map(([key, column]) => [key, { ...column, content: column.content.map(replace) }])) : value);
      }
      return saved;
    } finally { pending.current = false; if (alive.current) { setBusy(false); refresh(); } }
  };
  const filtersDisabled = busy || !!form || !!retry;
  const taskActionsDisabled = busy || loading || !!form || !!retry;
  const clearDrag = () => { dragSource.current = null; setDragged(null); setDropTarget(null); };
  // A refreshed observation or a changed view invalidates an in-flight drag.
  useEffect(() => { dragSource.current = null; setDragged(null); setDropTarget(null); }, [loading, board, filters, columnPages, form, retry]);
  const canDrag = task => board && !taskActionsDisabled && Object.keys(workflowLabels).some(target => moveCommand(task, target));
  const drop = (event, target) => {
    event.preventDefault();
    const task = dragSource.current;
    const command = !taskActionsDisabled && board && moveCommand(task, target);
    clearDrag();
    if (!command) {
      if (task?.workflowState === "DONE" && target === "IN_PROGRESS") setNotice("Reopen this task into To do first, then choose Start work.");
      return;
    }
    if (command.action === "reopen" && !window.confirm("Reopen this follow-up? Its current completion attribution will be cleared.")) return;
    if (command.action === "complete") return setForm({ task, completing: true });
    mutate(task, command.action, command.values);
  };
  const renderTask = task => <ExpandableRecordCard ref={mode === "project" && target?.record === String(task.id) ? focusReview : undefined} as="li" type="followUp" label={<> Follow-up </>}  data-mobile-tile={task.title} key={task.id} className={dragged?.id === task.id ? styles.dragging : undefined}
        initiallyOpen={mode === "project" && target?.record === String(task.id)}
        name={`follow-up ${task.title}`} description={task.description}
        summary={<>
        {board && <span className={styles.dragHandle} draggable={!!canDrag(task)} title={canDrag(task) ? "Drag to an available column, or use the action buttons" : "Use available task actions"} onDragStart={event => {
          if (!canDrag(task)) { event.preventDefault(); return; }
          readController.current?.abort();
          dragSource.current = task; setDragged(task); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", String(task.id));
        }} onDragEnd={clearDrag}>⠿ {canDrag(task) ? "Drag to move" : "Follow-up"}</span>}
        <RecordHeader as="div" className={styles.heading}><h3><RecordIcon type="followUp" />{task.title}</h3><span className={styles.badge}>{workflowLabel(task)}</span><span className={styles.badge}>{buckets[task.dueBucket] || task.dueBucket}</span></RecordHeader>
        <RecordMeta>{task.projectName} · Due {task.dueDate} · {task.assignee?.displayName}{task.assignee?.isDeleted !== false ? " (inactive employee)" : ""}{task.isDeleted ? " · Deleted" : ""}</RecordMeta>
        </>}>
        <RecordCardActions as="div" placement="section" className={styles.actions}>
          {canExportFollowUp(task) && <ActionButton disabled={busy || loading} onClick={() => { setError(""); setNotice(""); try { downloadFollowUpCalendar(task); setNotice("Calendar file downloaded. Import it into your calendar; later changes must be updated there manually."); } catch (err) { setError(err.message); } }}>Download calendar entry (.ics)</ActionButton>}
          {task.permissions?.canEdit && <ActionButton disabled={taskActionsDisabled} onClick={() => setForm({ task })}>Edit follow-up</ActionButton>}
          {supported && task.permissions?.canStartWork && <ActionButton disabled={taskActionsDisabled} onClick={() => mutate(task, "progress", { target: "IN_PROGRESS" })}>Start work</ActionButton>}
          {supported && task.permissions?.canReturnToTodo && <ActionButton disabled={taskActionsDisabled} onClick={() => mutate(task, "progress", { target: "TODO" })}>Return to To do</ActionButton>}
          {task.permissions?.canComplete && <ActionButton disabled={taskActionsDisabled} onClick={() => setForm({ task, completing: true })}>Mark completed</ActionButton>}
          {task.permissions?.canReopen && <ActionButton disabled={taskActionsDisabled} onClick={() => { if (window.confirm("Reopen this follow-up? Its current completion attribution will be cleared.")) mutate(task, "reopen"); }}>Reopen</ActionButton>}
          {task.permissions?.canDelete && <ActionButton disabled={taskActionsDisabled} onClick={() => { if (window.confirm("Delete this follow-up? An administrator can restore it.")) mutate(task, "delete"); }}>Delete follow-up</ActionButton>}
          {task.permissions?.canRestore && <ActionButton disabled={taskActionsDisabled} onClick={() => mutate(task, "restore")}>Restore follow-up</ActionButton>}
        </RecordCardActions><FollowUpDetails task={task} authFetch={authFetch} disabled={taskActionsDisabled} onAttachmentOperation={attachmentOperation} observation={revision} />
      </ExpandableRecordCard>;
  const retryPermission = retry && (retry.action === "progress" ? retry.values.target === "TODO" ? "canReturnToTodo" : "canStartWork" : { save: "canEdit", complete: "canComplete", reopen: "canReopen", delete: "canDelete", restore: "canRestore" }[retry.action]);
  const loadedColumns = columns ? boardColumns(columns) : null;
  return <>
    <div className={styles.queueToolbar}>{scopeControls}
    <div data-action-group="section" className={styles.actions} aria-label="Follow-up view" aria-hidden={!supported} style={{ visibility: supported ? "visible" : "hidden" }}>{["board", "list"].map(value => <ActionButton key={value} aria-pressed={(board ? "board" : "list") === value} disabled={filtersDisabled || (value === "board" && (filters.deleted || data?.projectDeleted))} onClick={() => { if ((form || retry) && !confirmDiscardUnsavedChanges()) return; setForm(null); setRetry(null); setView(value); localStorage.setItem("follow-up-view", value); }}>{value === "list" ? "List" : "Board"}</ActionButton>)}</div>
    </div>
    {board && <GuidanceNote className={styles.muted}>Drag a card by its handle to an available column, or use its action buttons. Reopening Done work requires confirmation and returns it to To do; start work separately afterwards. Deadline warnings are independent of progress. Each column has its own pages and observed total; concurrent changes can affect counts. The board updates automatically when you are not editing or moving a task.</GuidanceNote>}

    <div data-action-group="section" className={styles.actions}>{data?.canCreate && <ActionButton disabled={taskActionsDisabled} onClick={() => setForm({ task: null })}>New follow-up</ActionButton>}</div>
    <FilterPanel as="section" showHeading title="Filter follow-ups" guidance={<> These controls change which tasks you see. To assign a task, use Responsible employee in its form. </>} className={styles.filterPanel} aria-label="Filter follow-ups">


    {form && <p className={styles.muted}>Close or save your draft to change filters.</p>}
    <div className={styles.filters}>
      {!board && <><label>Status<select value={filters.status} disabled={filtersDisabled || board} onChange={(e) => changeFilter("status", e.target.value)}><option value="ALL">All statuses</option><option value="OPEN">Open</option><option value="COMPLETED">Completed</option></select></label>
      <label>Deadline group<SearchableSelect value={filters.due} disabled={filtersDisabled || board || filters.status !== "OPEN" || filters.deleted} onChange={(e) => changeFilter("due", e.target.value)}><option value="">All deadlines</option>{Object.entries(buckets).slice(0, 4).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</SearchableSelect></label></>}
      <label>Due from<input type="date" value={filters.dueFrom} disabled={filtersDisabled} onChange={(e) => changeFilter("dueFrom", e.target.value)} /></label>
      <label>Due through<input type="date" value={filters.dueTo} disabled={filtersDisabled} onChange={(e) => changeFilter("dueTo", e.target.value)} /></label>
      {mode === "project" && supported && <EmployeeFilter employees={employees} value={filters.assigneeEmployeeId} disabled={filtersDisabled} onChange={value => changeFilter("assigneeEmployeeId", value)} />}
      {mode === "project" && <label><input type="checkbox" checked={filters.deleted} disabled={filtersDisabled} onChange={(e) => changeFilter("deleted", e.target.checked)} /> Deleted follow-ups only</label>}
    </div>
    {board && <p className={styles.muted}>Switch to List to filter by status or deadline group.</p>}
    </FilterPanel>
    {loading && !data && <LoadingState>Loading follow-ups…</LoadingState>}{error && <ErrorState>{error}</ErrorState>}{notice && <p role="status">{notice}</p>}
    {form?.completing && <CompletionForm task={form.task} busy={busy || loading}
      blocked={!!retry || !!error || !data || !form.task.permissions?.canComplete}
      onCancel={() => { setForm(null); setRetry(null); }} onSave={values => mutate(form.task, "complete", values)} />}
    {form && !form.completing && <><TaskForm task={form.task} projectId={projectId} employees={employees} busy={busy || loading} blocked={!!retry || !!error || !data || (form.task ? !form.task.permissions?.canEdit : !data?.canCreate)} onCancel={() => { setForm(null); setRetry(null); }} onSave={values => mutate(form.task, "save", values)} />{employeeError && <ErrorState>{employeeError}</ErrorState>}</>}
    {retry && <section className={styles.form} aria-label="Review failed follow-up action"><p>Your intended action and any entered text are retained. Review the refreshed task before retrying; an uncertain request may already have succeeded.</p>{freshTask && <p>Current: {freshTask.title} · {workflowLabel(freshTask)} · Revision {freshTask.revision} · Assigned to {freshTask.assignee?.displayName} · Due {freshTask.dueDate}</p>}<ActionButton disabled={busy || loading || !!error || !data || (retry.task ? !freshTask?.permissions?.[retryPermission] : !data?.canCreate)} onClick={() => { if (form) { setForm(f => ({ ...f, task: retry.task ? freshTask : null })); setRetry(null); } else mutate(freshTask, retry.action, retry.values); }}>I reviewed the refreshed state; {form ? "enable save" : "retry action"}</ActionButton><span data-action-group="section"><ActionButton disabled={busy} onClick={() => { setForm(null); setRetry(null); }}>Cancel intended action</ActionButton></span></section>}
    {data && <>
      <p className={styles.muted}>Business date: {data.today} · {data.businessTimezone}. Upcoming means tomorrow through {data.upcomingThrough}.</p>
      {data.mappingStatus === "NO_EMPLOYEE" && <p>Your account has no employee mapping. Ask an administrator to check your account.</p>}
      {data.mappingStatus === "EMPLOYEE_INACTIVE" && <p>Your linked employee is inactive. Personal follow-ups are unavailable until the account mapping is resolved.</p>}
      {data.projectDeleted === true && <p>This project is deleted. Follow-ups are retained as read-only records.</p>}
      {!board && !loading && !data.content.length && (!data.mappingStatus || data.mappingStatus === "MAPPED") && <EmptyState>No follow-ups match these filters.</EmptyState>}
      {board ? <div className={styles.board}>{Object.entries(workflowLabels).map(([state, title]) => <section key={state} className={`${styles.column} ${dragged && moveCommand(dragged, state) ? styles.dropAllowed : ""} ${dropTarget === state ? styles.dropOver : ""}`} aria-label={`${title} column`} onDragOver={event => {
        if (!taskActionsDisabled && moveCommand(dragSource.current, state)) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDropTarget(state); }
      }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDropTarget(null); }} onDrop={event => drop(event, state)}><h3>{title} <span className={styles.badge}>{columns?.[state]?.totalElements ?? "…"}</span></h3>{loadedColumns && <><ul className={styles.list}>{loadedColumns[state].map(renderTask)}</ul>{!loadedColumns[state].length && <EmptyState>No cards on this page.</EmptyState>}<PaginationControls page={columnPages[state]} totalPages={columns[state].totalPages} onPage={value => setColumnPages(p => ({ ...p, [state]: value }))} label={title} showCount={false} disabled={filtersDisabled || loading} /></>}</section>)}</div> : <ul className={styles.list}>{data.content.map(renderTask)}</ul>}
      {!board && <PaginationControls page={page} totalPages={data.totalPages} totalElements={data.totalElements} onPage={setPage} countLabel="follow-ups" disabled={filtersDisabled || loading} />}
    </>}
  </>;
}
export default function FollowUps({ initialMode = "project" }) {
  const { selectedProjectId } = useContext(ProjectContext);
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  const [mode, setMode] = useState(initialMode);
  const { confirmDiscardUnsavedChanges } = useUnsavedChanges();
  const scopeControls = <div data-action-group="section" className={styles.actions}><ActionButton aria-pressed={mode === "project"} onClick={() => { if (confirmDiscardUnsavedChanges()) setMode("project"); }}>Selected project</ActionButton><ActionButton aria-pressed={mode === "mine"} onClick={() => { if (confirmDiscardUnsavedChanges()) setMode("mine"); }}>My follow-ups</ActionButton></div>;
  return <section data-page-shell="surface" className={styles.page}><h2>Follow-ups</h2><GuidanceNote title="About follow-ups" className={styles.muted}>Track project actions, deadlines and responsible people. Completing an action does not approve documents or satisfy a checklist.</GuidanceNote>
    <GuidanceNote title="Calendar downloads" className={styles.muted}>Download an open follow-up as an all-day calendar entry on its deadline. The file contains its title, description, project and responsible employee. Import it into Outlook or another calendar yourself. This is a snapshot: edits, completion and deletion do not update imported entries. Reimporting may create duplicates. No invitation or automatic notification is sent.</GuidanceNote>
    <GuidanceNote title="Which follow-ups are shown" className={styles.muted}>Selected project shows that project’s follow-ups. My follow-ups shows your employee’s assigned work across all active projects, regardless of the project selected above.</GuidanceNote>
    {mode === "project" && !selectedProjectId ? <>{scopeControls}<p>Select a project to see its follow-ups.</p></> : <Queue key={`${mode}-${mode === "project" ? selectedProjectId : "all"}`} mode={mode} projectId={mode === "project" ? selectedProjectId : null} authFetch={authFetch} scopeControls={scopeControls} />}
  </section>;
}
