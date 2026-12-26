import useReadRefresh from "../../hooks/useReadRefresh";
import RecordMeta from "../../components/RecordMeta/RecordMeta";
import { EmptyState } from "../../components/ReadState/ReadState";
import FilterPanel from "../../components/FilterPanel/FilterPanel";
import RecordHeader from "../../components/RecordHeader/RecordHeader";
import RecordWorkspace from "../../components/RecordCard/RecordWorkspace";
import RecordExcerpt from "../../components/RecordCard/RecordExcerpt";
import RecordCard, { RecordCardActions } from "../../components/RecordCard/RecordCard";
import GuidanceNote from "../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../components/ActionButton/ActionButton";
import RecordIcon from "../../components/RecordIcon/RecordIcon";
import useScrollToEditor from "../../hooks/useScrollToEditor";
import { draftIsDirty, savedDraft } from "../../utils/savedDraft";
import useAutomaticRefresh from "../../hooks/useAutomaticRefresh";
import { WorkflowIntro, WorkflowStep } from "../../components/Workflow/Workflow";
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BASE_URL } from "../../config/api";
import { ProjectContext } from "../../context/ProjectContext";
import { useUnsavedChange } from "../../context/UnsavedChangesContext";
import { createAuthFetch } from "../../utils/http";
import { Attribution, Pagination, ReadState } from "../Results/ResultViews";
import { blankObservation, commandPermission, label, observationDraft, readManagement, useManagementRead } from "./managementApi";
import { Associations, Decisions, DecisionSummary, ManagementHistory } from "./ManagementViews";
import ManagementEditor, { titles } from "./ManagementEditor";
import styles from "./Management.module.scss";

function RecordDetail({ openSequence = 0, id, base, projectId, authFetch, refresh, reload, poll, onClose, initialForm }) {
  const endpoint = `${base}/${id}`;
  const initialOpenSequence = useRef(openSequence).current;
  const detail = useManagementRead(authFetch, endpoint, refresh);
  const [form, setForm] = useState(initialForm || null), [busy, setBusy] = useState(false);
  const pending = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useUnsavedChange(`management-record-${projectId}-${id}`, busy || draftIsDirty(form));
  const reviewHistory = useManagementRead(authFetch, form?.reviewRequired ? `${endpoint}/history?page=0&size=20` : null, refresh);
  const kind = form?.action?.endsWith("-remove") ? form.action.split("-")[0] : null;
  const removalPage = useManagementRead(authFetch, kind ? `${endpoint}/${kind}?includeRemoved=${form.link.includeRemoved}&page=${form.link.page}&size=20` : null, refresh);
  const record = detail.data;
  const detailRef = useScrollToEditor((!!record && (!initialForm || openSequence !== initialOpenSequence)) ? openSequence + 1 : false);
  const permitted = !!record && (kind ? removalPage.data?.content.some(link => link.id === form.link.id && link.permissions?.canRemove) : record.permissions?.[commandPermission[form?.action]]);
  const blocked = !record || detail.loading || removalPage.loading || !permitted || (form?.reviewRequired && (reviewHistory.loading || !reviewHistory.data));
  const locked = busy || !!form || detail.loading;
  useAutomaticRefresh(poll, locked);
  function open(action, link) {
    let draft = { reason: "" };
    if (action === "edit") draft = { ...observationDraft(record), reason: "" };
    if (action === "response") draft = { disposition: record.response?.disposition || "ACTIONS_REQUIRED", text: record.response?.text || "", responseDate: record.response?.responseDate || record.today, reason: "" };
    if (action === "reviews") draft = { reviewDate: record.today, note: "" };
    if (action === "resolve") draft = { resolvedDate: record.today, reason: "", outstandingActionExplanation: "" };
    setForm({ action, link, draft, record, expectedRevision: record.revision, manifest: { ...record.expectedFollowUpRevisions } });
  }
  async function save(body) {
    if (pending.current || blocked || form.reviewRequired) return;
    pending.current = true; setBusy(true);
    const action = form.action;
    const path = action === "edit" ? "" : kind ? `/${kind}/${form.link.id}/remove` : `/${action}`;
    try {
      const result = await authFetch(`${endpoint}${path}`, { method: ["edit", "response"].includes(action) ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, expectedRevision: form.expectedRevision }) }).then(readManagement);
      if (alive.current) setForm(form.action === "edit" ? savedDraft(form, result) : null);
    } catch (e) { if (alive.current) setForm(f => ({ ...f, error: e.message, reviewRequired: true })); }
    finally { pending.current = false; if (alive.current) { setBusy(false); reload(); } }
  }
  const buttons = names => <div data-action-group="section" className={styles.actions}>{names.map(action => record?.permissions?.[commandPermission[action]] && <ActionButton editorBlocked={Boolean(form)} key={action} disabled={locked} onClick={() => open(action)}>{["actions", "evidence"].includes(action) && <RecordIcon type="link" />}{titles[action]}</ActionButton>)}</div>;
  return <RecordCard as="section" variant="detail" viewing type={record?.type === "LESSON" ? "lesson" : "finding"} label={<> {record?.type === "LESSON" ? "Lesson" : "Finding"} </>} ref={detailRef}  className={styles.panel} style={{ scrollMarginTop: 16 }} aria-label="Finding or lesson details"><RecordCardActions as="div" placement="section" className={styles.actions}><ActionButton editorBlocked={Boolean(form)} disabled={!!form || busy} data-reveal-focus onClick={onClose}><RecordIcon type="close" />Close record</ActionButton></RecordCardActions><ReadState state={detail} />
    {record && <><h3>{record.title} · #{record.id}</h3><RecordMeta>{label(record.type)} · {label(record.state)}{record.isDeleted ? " · Deleted" : ""}</RecordMeta><WorkflowIntro>Capture an observation, decide how to respond, link any follow-up work and record a reasoned management resolution. Lessons can be retained without a management response.</WorkflowIntro><WorkflowStep number={1} title="Understand the observation" description="Describe the finding or lesson, when it was observed and its source."><p className={styles.text}>{record.observation}</p><RecordMeta>Observed on {record.observedDate} · {label(record.sourceType)}{record.sourceReference ? ` · ${record.sourceReference}` : ""}</RecordMeta><RecordMeta>Created <Attribution at={record.createdAt} actor={record.createdBy} /></RecordMeta>
      {buttons(["edit"])}</WorkflowStep><WorkflowStep number={2} title="Record the response" description="For a finding, record the management response before resolution. A lesson may be retained without a response."><Decisions record={record} section="response" />{buttons(["response"])}</WorkflowStep>
      <WorkflowStep number={3} title="Link actions and evidence" description="Link existing follow-ups and exact document versions. Review progress here; complete tasks in Follow-ups."><Associations kind="actions" endpoint={endpoint} authFetch={authFetch} refresh={refresh} open={open} locked={locked || !record} /><Associations kind="evidence" endpoint={endpoint} authFetch={authFetch} refresh={refresh} open={open} locked={locked || !record} /><Decisions record={record} section="review" />{buttons(["actions", "evidence", "reviews"])}</WorkflowStep>
      <WorkflowStep number={4} title="Resolve and reassess" description="Record a reasoned decision, explaining any outstanding actions. Resolution does not complete tasks. Reopen before making changes or reaffirming after linked work changes."><DecisionSummary record={record} /><Decisions record={record} section="resolution" />
      {record.state === "RESOLVED" && <p>Reopen before changing the observation, response, reviews or associations.</p>}
      {buttons(["resolve", "reopen"])}</WorkflowStep>{buttons(["delete", "restore"])}
    </>}
    {form && <ManagementEditor form={form} setForm={setForm} projectId={projectId} authFetch={authFetch} refresh={refresh} today={record?.today || form.record.today} busy={busy} blocked={blocked} onSave={save} onCancel={() => setForm(null)} onReview={() => setForm(f => ({ ...f, record, expectedRevision: record.revision, manifest: { ...record.expectedFollowUpRevisions }, reviewRequired: false, error: "", draft: f.action === "actions" ? { ...f.draft, followUp: null } : f.draft }))} />}
    {form && <><ReadState state={reviewHistory} /><ReadState state={removalPage} /></>}
    <ManagementHistory endpoint={endpoint} authFetch={authFetch} refresh={refresh} />
  </RecordCard>;
}

export function ManagementRegister({ projectId, authFetch }) {
  const base = `${BASE_URL}/api/projects/${projectId}/management-records`;
  const [filters, setFilters] = useState({ type: "ALL", state: "ALL", deleted: false }), [page, setPage] = useState(0);
  const [openSequence, setOpenSequence] = useState(0);
  const [refresh, reload, poll] = useReadRefresh(), [selected, setSelected] = useState(null), [form, setForm] = useState(null), [busy, setBusy] = useState(false);
  const pending = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const query = new URLSearchParams({ ...filters, page, size: 20 });
  const list = useManagementRead(authFetch, `${base}?${query}`, refresh);
  useAutomaticRefresh(poll, !!form || busy || !!selected || list.loading);
  const savedRecord = useManagementRead(authFetch, form?.record?.id ? `${base}/${form.record.id}` : null, refresh);
  const editorBlocked = form?.action === "edit"
    ? savedRecord.loading || !savedRecord.data?.permissions?.canEdit
    : list.loading || !list.data?.canCreate;
  useUnsavedChange(`new-management-${projectId}`, busy || draftIsDirty(form));
  const change = (key, value) => { setFilters(f => ({ ...f, [key]: value })); setPage(0); };
  async function create(body) {
    if (pending.current || form.reviewRequired || editorBlocked) return;
    pending.current = true; setBusy(true);
    try {
      const record = await authFetch(form.action === "edit" ? `${base}/${form.record.id}` : base, { method: form.action === "edit" ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form.action === "edit" ? { ...body, expectedRevision: form.expectedRevision } : body) }).then(readManagement);
      if (!record.id) throw new Error("The save response was incomplete. Review the refreshed list before retrying.");
      const editor = savedDraft(form, record);
      // Keep the mounted editor and the list above it stable until the user closes it.
      if (alive.current) setForm(editor);
    } catch (e) { if (form.action === "create") reload(); if (alive.current) setForm(f => ({ ...f, error: e.message, reviewRequired: true })); }
    finally { pending.current = false; if (alive.current) { setBusy(false); savedRecord.retry(); } }
  }
  return <>
    <div data-action-group="section" className={styles.actions}>{list.data?.canCreate && <ActionButton recordBlocked={Boolean(selected)} editorBlocked={Boolean(form)} disabled={!!form || !!selected || busy} onClick={() => setForm({ action: "create", draft: { ...blankObservation(), observedDate: list.data.today } })}>Create finding or lesson</ActionButton>}</div>
    <FilterPanel as="div" title="Filter findings and lessons" guidance={<>Choose the record type and management state to narrow this list. Show deleted records only switches to retained deleted records. These filters do not edit or resolve a record.</>} className={styles.filters}><label>Record type filter<select value={filters.type} onChange={e => change("type", e.target.value)}><option value="ALL">Findings and lessons</option><option value="FINDING">Findings</option><option value="LESSON">Lessons</option></select></label><label>Management state<select value={filters.state} onChange={e => change("state", e.target.value)}><option value="ALL">All states</option><option value="OPEN">Open</option><option value="RESOLVED">Resolved</option></select></label><label><input type="checkbox" checked={filters.deleted} onChange={e => change("deleted", e.target.checked)} />Show deleted records only</label></FilterPanel>
    <ReadState state={list} />{list.data?.projectDeleted && <p>This project is inactive. Retained records are read-only.</p>}
    <RecordWorkspace className={styles.list} records={list.data?.content} selected={selected}
      onOpen={id => { setSelected(id); setOpenSequence(n => n + 1); }}
      detail={selected && <RecordDetail openSequence={openSequence} key={selected} id={selected} base={base} projectId={projectId} authFetch={authFetch} refresh={refresh} reload={reload} poll={poll} onClose={() => { setSelected(null); }} />}>
      {(record, summaryProps, openProps) => (
        <RecordCard as="li" {...summaryProps} type={record.type === "LESSON" ? "lesson" : "finding"} label={<> {record.type === "LESSON" ? "Lesson" : "Finding"} </>}  key={record.id}>
          <RecordHeader as="div" className={styles.heading}><h3><RecordIcon type={record.type === "LESSON" ? "lesson" : "finding"} />{record.title}</h3>
            <RecordCardActions placement="header"><ActionButton recordBlocked={selected != null && selected !== record.id} editorBlocked={Boolean(form)} disabled={!!form || busy || (selected != null && selected !== record.id)} {...openProps}><RecordIcon type="open" />Open record #{record.id} · {record.title || "Name unavailable"}</ActionButton></RecordCardActions>
          </RecordHeader>
          <RecordMeta>{label(record.type)} · Observed {record.observedDate}</RecordMeta><RecordExcerpt text={record.observation} label="Observation" /><DecisionSummary record={record} />
        </RecordCard>
      )}
    </RecordWorkspace>
    {list.data && !list.data.content.length && <EmptyState>No records match these filters.</EmptyState>}<Pagination data={list.data} page={page} setPage={setPage} label="records" disabled={list.loading || busy} />
    {form && <ManagementEditor form={form} setForm={setForm} projectId={projectId} authFetch={authFetch} refresh={refresh} today={list.data?.today} busy={busy} blocked={editorBlocked} onSave={create} onCancel={() => { setForm(null); reload(); }} onReview={() => setForm(f => ({ ...f, ...(f.action === "edit" ? { record: savedRecord.data, expectedRevision: savedRecord.data.revision } : {}), error: "", reviewRequired: false }))} />}
  </>;
}
export default function Management() {
  const { selectedProjectId } = useContext(ProjectContext);
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  return <section data-page-shell="surface" className={styles.page}><h2>Findings & lessons</h2><GuidanceNote>Record observations, learning and management responses. Link actions from Follow-ups and exact supporting document versions. Resolution is an attributed management decision; it does not complete tasks or verify outcomes.</GuidanceNote>{selectedProjectId ? <ManagementRegister key={selectedProjectId} projectId={selectedProjectId} authFetch={authFetch} /> : <p>Select a project to view its findings and lessons.</p>}</section>;
}
