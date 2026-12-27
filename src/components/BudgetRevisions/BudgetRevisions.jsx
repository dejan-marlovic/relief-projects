import RecordCard from "../RecordCard/RecordCard";
import DetailsGrid from "../DetailsGrid/DetailsGrid";
import AttentionNotice from "../AttentionNotice/AttentionNotice";
import { LoadingState, ErrorState } from "../ReadState/ReadState";
import GuidanceNote from "../GuidanceNote/GuidanceNote";
import ActionButton from "../ActionButton/ActionButton";
import DocumentLabel from "../DocumentLabel/DocumentLabel";
import useRefreshLoading from "../../hooks/useRefreshLoading";
import useAutomaticRead from "../../hooks/useAutomaticRead";
import useArchivedProject from "../../hooks/useArchivedProject";
import SearchableSelect from "../SearchableSelect/SearchableSelect";
import RecordReference, { isRecordReference } from "../RecordReference/RecordReference";
import { HistoryPagination, HistoryTimeline, HistoryEntry } from "../ActivityHistory/ActivityHistory";
import StepEditor from "../StepEditor/StepEditor";
import { WorkflowIntro, WorkflowStep, HistoryIntro } from "../Workflow/Workflow";
import BudgetExecution from "../BudgetExecution/BudgetExecution";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BASE_URL } from "../../config/api";
import { createAuthFetch, safeReadJson } from "../../utils/http";
import { useAuth } from "../../context/AuthContext";
import { useUnsavedChange } from "../../context/UnsavedChangesContext";
import { stockholmToday } from "../../utils/fundingReceipts";
import { downloadDocument } from "../../utils/documentDownload";
import { budgetOptionLabel } from "../../utils/budgetDisplay";
import styles from "../ProjectCloseout/ProjectCloseout.module.scss";

async function read(response) {
  const data = await safeReadJson(response);
  if (!response.ok) throw new Error([...new Set([data?.message, ...Object.values(data?.fieldErrors || {})].filter(Boolean))].join(" ") || `Request failed (${response.status}).`);
  if (!data) throw new Error("The response could not be read. Refresh before trying again.");
  return data;
}
const words = value => String(value || "").replaceAll("_", " ").toLowerCase();

export function RevisionPanel({ budget, onChanged, disabled = false }) {
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  const archivedProject = useArchivedProject(budget.projectId);
  const { hasAnyRole, hasRole } = useAuth();
  const editor = !archivedProject && hasAnyRole("ADMIN", "FINANCE"), reviewer = !archivedProject && hasAnyRole("ADMIN", "APPROVER"), admin = !archivedProject && hasRole("ADMIN");
  const [data, setData] = useState(null), [history, setHistory] = useState(null), [page, setPage] = useState(0);
  const [readError, setReadError] = useState("");
  const [refresh, setRefresh] = useState(0), [loading, setLoading, initialLoading] = useRefreshLoading(true, budget.id), [error, setError] = useState("");
  const [form, setForm] = useState(null), [busy, setBusy] = useState(false), [blocked, setBlocked] = useState(false);
  const [documents, setDocuments] = useState([]), [donors, setDonors] = useState([]), [optionsError, setOptionsError] = useState("");
  const pending = useRef(false);
  useUnsavedChange(`budget-revisions-${budget.id}`, Boolean(form));
  const endpoint = `${BASE_URL}/api/budgets/${budget.id}/revisions`;
  useEffect(() => {
    const listener = () => { if (!form && !busy) setRefresh(n => n + 1); };

    window.addEventListener("budget-revisions-changed", listener);
    return () => { window.removeEventListener("budget-revisions-changed", listener); };
  }, [form, busy]);
  useAutomaticRead(React.useCallback(async (controller, background) => {
    if (!background) { setLoading(true); }
    try {
      const next = await read(await authFetch(endpoint, { signal: controller.signal, cache: "no-store" }));
      if (!next.budget || !Array.isArray(next.members)) throw new Error("Invalid revision response.");
      if (controller.signal.aborted) return;
      setData(next);
      const events = next.family ? await read(await authFetch(`${BASE_URL}/api/budget-revision-families/${next.family.id}/decisions?page=${page}&size=20`, { signal: controller.signal, cache: "no-store" })) : { content: [], totalPages: 0, totalElements: 0 };
      if (!Array.isArray(events.content)) throw new Error("Decision history could not be read.");
      if (!controller.signal.aborted) { setHistory(events); setReadError(""); }
    } catch (err) {
      if (!controller.signal.aborted) { setHistory(null); setReadError(err.message); }
    } finally {
      if (!background && !controller.signal.aborted) setLoading(false);
    }
  }, [authFetch, endpoint, refresh, page, budget.contentRevision, setLoading]), loading || busy || !!form);
  const needsOptions = form && ["decision", "correct", "add"].includes(form.action);
  useEffect(() => {
    if (!needsOptions) return undefined;
    const controller = new AbortController(); setOptionsError(""); setDocuments([]); setDonors([]);
    Promise.all([
      authFetch(`${BASE_URL}/api/documents/project/${budget.projectId}`, { signal: controller.signal }).then(read),
      authFetch(`${BASE_URL}/api/organizations/active`, { signal: controller.signal }).then(read),
    ]).then(([docs, orgs]) => {
      if (!Array.isArray(docs) || !Array.isArray(orgs)) throw new Error("Evidence or donors unavailable.");
      if (!controller.signal.aborted) { setDocuments(docs.filter(d => d.isDeleted !== true && String(d.projectId) === String(budget.projectId))); setDonors(orgs); }
    }).catch(err => { if (!controller.signal.aborted) setOptionsError(err.message); });
    return () => controller.abort();
  }, [authFetch, budget.projectId, needsOptions]);
  const family = data?.family, current = data?.budget || budget;
  const members = data?.members || [], decisions = data?.donorDecisions || [];
  const budgetReference = id => { const member = members.find(item => String(item.id) === String(id)); return member ? budgetOptionLabel(member) : `Budget #${id} · Name unavailable`; };
  const approved = current.lifecycleStatus === "APPROVED";
  const unfinished = members.some(m => m.isDeleted !== true && ["DRAFT", "RETURNED", "SUBMITTED"].includes(m.lifecycleStatus));
  const highestApproved = members.filter(m => m.isDeleted !== true && m.lifecycleStatus === "APPROVED").at(-1);
  const open = (action, decision = null) => {
    setError(""); setBlocked(false);
    setForm({ action, decision, expectedFamilyRevision: family?.revision, expectedSourceRevision: current.contentRevision,
      budgetName: "", reason: "", kind: decision?.kind || "APPROVED", donorOrganizationId: "", decisionDate: stockholmToday(), reference: "", explanation: "", documentIds: [], donorDecisionId: "", confirmed: false });
  };
  const change = (name, value) => setForm(old => ({ ...old, [name]: value }));
  const stale = form && (form.action === "copy" ? form.expectedSourceRevision !== current.contentRevision : form.expectedFamilyRevision !== family?.revision);
  const submit = async event => {
    event.preventDefault();
    if (pending.current || disabled || blocked || stale || loading || !form) return;
    let path, method = "POST", body;
    const replacement = { kind: form.kind, donorOrganizationId: Number(form.donorOrganizationId), decisionDate: form.decisionDate, reference: form.reference.trim() || null, explanation: form.explanation.trim(), documentIds: form.documentIds.map(Number) };
    if (form.action === "copy") {
      path = `/api/budgets/${budget.id}/revisions`;
      body = { expectedSourceRevision: form.expectedSourceRevision, budgetName: form.budgetName.trim(), reason: form.reason.trim() };
      if (form.confirmed) body.confirmedLocalCurrencyId = current.localCurrencyId;
    } else {
      body = { expectedFamilyRevision: form.expectedFamilyRevision };
      if (form.action === "decision") { path = `/api/budgets/${budget.id}/donor-decisions`; Object.assign(body, replacement); }
      if (form.action === "correct") { path = `/api/budget-donor-decisions/${form.decision.id}/corrections`; Object.assign(body, { reason: form.reason.trim(), replacement }); }
      if (form.action === "void") { path = `/api/budget-donor-decisions/${form.decision.id}/void`; body.reason = form.reason.trim(); }
      if (["add", "remove"].includes(form.action)) { path = `/api/budget-donor-decisions/${form.decision.id}/documents${form.action === "remove" ? "/remove" : ""}`; Object.assign(body, { reason: form.reason.trim(), documentIds: form.documentIds.map(Number) }); }
      if (form.action === "select") { path = `/api/budget-revision-families/${family.id}/current-plan`; method = "PUT"; Object.assign(body, { budgetId: budget.id, donorDecisionId: Number(form.donorDecisionId), reason: form.reason.trim() }); }
    }
    pending.current = true; setBusy(true); setError("");
    try {
      const result = await read(await authFetch(`${BASE_URL}${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
      if (!result.family || !result.budget) throw new Error("Uncertain result. Review state and history.");
      setForm(null); setBlocked(false); onChanged?.(result); window.dispatchEvent(new Event("budget-revisions-changed"));
    } catch (err) { setBlocked(true); setError(`${err.message} Your draft is retained. Review refreshed state and history before retrying; no command is retried automatically.`); }
    finally { pending.current = false; setBusy(false); setPage(0); setRefresh(n => n + 1); }
  };
  const evidenceChoices = form?.action === "remove" ? (form.decision.currentEvidence || []).map(d => ({ id: d.documentId, documentName: d.capturedName })) : documents;
  const decisionFields = form && ["decision", "correct"].includes(form.action);
  return <div className={styles.panel}>
    <GuidanceNote className={styles.hint}>Selecting a current plan changes planning displays. Financial execution requires separate activation with shared cost ceilings; existing awards and commitments retain their original references.</GuidanceNote>
    {(error || readError || optionsError || blocked) && <ActionButton type="button" disabled={busy || loading} onClick={() => { setError(""); setRefresh(n => n + 1); }}>Retry revisions and history</ActionButton>}
    {initialLoading && <LoadingState>Loading revisions…</LoadingState>}{(error || readError) && <ErrorState>{error || readError}</ErrorState>}
    {data && <><WorkflowIntro>Prepare a revised budget, record donor decisions and choose the current plan. Financial execution is a separate activation: existing awards and commitments retain their original references.</WorkflowIntro><WorkflowStep number={1} title="Prepare the revised plan" description="Create a planning revision from an eligible approved budget. Edit its costs and obtain internal approval using the budget controls before moving on.">
      {family ? <><p>Current plan: <strong>{family.currentPlanBudgetId ? budgetReference(family.currentPlanBudgetId) : "Not selected — family planning total unavailable"}</strong></p><p>Original financial budget: <strong>{budgetReference(family.financialBudgetId)}</strong> · Latest revision: {budgetReference(family.latestRevisionBudgetId)}</p>
        <ul>{members.map(m => <li key={m.id}>{budgetOptionLabel(m)} · Internal status: {words(m.lifecycleStatus)}{m.isDeleted ? " · Deleted" : ""}{m.id === family.currentPlanBudgetId ? " · Current plan" : ""}</li>)}</ul>
      </> : <p>Standalone budget. Creating a revision registers it as the original financial basis. No historical approval or family relationship is inferred.</p>}
      {(data.issues || []).map((issue, i) => <AttentionNotice key={i}>{issue.code === "PLANNING_FINANCIAL_BASIS_DIFFER" ? "The current plan differs from the original budget. Financial execution below determines new funding eligibility; existing references are retained." : issue.message}</AttentionNotice>)}

      {!form && editor && approved && !unfinished && (!highestApproved || highestApproved.id === budget.id) && <span data-action-group="section"><ActionButton disabled={disabled || loading} onClick={() => open("copy")}>Create planning revision</ActionButton></span>}
      </WorkflowStep>
      {form && <StepEditor title={<>{({ copy: "Create planning revision", decision: "Record one donor’s decision", correct: "Correct recorded decision", void: "Void recorded decision", select: "Select current plan", add: "Add exact-version evidence", remove: "Remove selected evidence" })[form.action]}</>} description="Record the selected planning revision or donor decision. Planning, donor decisions and financial execution remain separate." heading={<h4>{({ copy: "Create planning revision", decision: "Record one donor’s decision", correct: "Correct recorded decision", void: "Void recorded decision", select: "Select current plan", add: "Add exact-version evidence", remove: "Remove selected evidence" })[form.action]}</h4>} footer={<><fieldset disabled={busy || disabled}><ActionButton type="submit" disabled={blocked || stale || loading || Boolean(optionsError && needsOptions)}>Save {form.action === "copy" ? "revision" : "decision"}</ActionButton><ActionButton type="button" onClick={() => { setForm(null); setBlocked(false); setError(""); }}>Close editor</ActionButton></fieldset></>} scrollKey={form.action} className={styles.form} onSubmit={submit}>
        <fieldset disabled={busy || disabled}>
          {form.action === "copy" && <><label>New budget name<input required maxLength={150} value={form.budgetName} onChange={e => change("budgetName", e.target.value)} /></label><label><input type="checkbox" checked={form.confirmed} onChange={e => change("confirmed", e.target.checked)} /> I confirm the copied limit is in local currency #{current.localCurrencyId} · {current.localCurrencyName || "Name unavailable"}. Required for legacy unconfirmed limits; this does not change the original.</label></>}
          {decisionFields && <><GuidanceNote className={styles.hint}>This records one selected donor’s decision, not approval by all financiers. Corrections do not inherit evidence.</GuidanceNote><label>Decision<select value={form.kind} onChange={e => change("kind", e.target.value)}><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="ADDENDUM_RECORDED">Addendum recorded</option></select></label><label>Governing donor<SearchableSelect required value={form.donorOrganizationId} onChange={e => change("donorOrganizationId", e.target.value)}><option value="">Select donor</option>{donors.map(d => <option key={d.id} value={d.id}>{d.organizationName || d.name}</option>)}</SearchableSelect></label><label>Decision date<input required type="date" min="1000-01-01" max={stockholmToday()} value={form.decisionDate} onChange={e => change("decisionDate", e.target.value)} /></label><label>Reference (optional)<input maxLength={150} value={form.reference} onChange={e => change("reference", e.target.value)} /></label><label>Explanation<textarea required maxLength={1000} value={form.explanation} onChange={e => change("explanation", e.target.value)} /></label></>}
          {(decisionFields || ["add", "remove"].includes(form.action)) && <fieldset><legend>Exact document versions</legend>{optionsError && <ErrorState>{optionsError}</ErrorState>}{evidenceChoices.map(d => <label key={d.id}><input type="checkbox" checked={form.documentIds.includes(String(d.id))} onChange={e => change("documentIds", e.target.checked ? [...form.documentIds, String(d.id)] : form.documentIds.filter(id => id !== String(d.id)))} /><DocumentLabel>{d.documentName}</DocumentLabel> · Document #{d.id}{d.versionNumber ? ` · Version ${d.versionNumber}` : ""}</label>)}{!form.documentIds.length && <p className={styles.hint}>No evidence selected. A decision without evidence is an unverified recorded assertion.</p>}</fieldset>}
          {form.action === "select" && <><p>Select a nonvoid approval for this budget. This changes planning displays only.</p><label>Governing approval<SearchableSelect required value={form.donorDecisionId} onChange={e => change("donorDecisionId", e.target.value)}><option value="">Select approval</option>{decisions.filter(d => d.budgetId === budget.id && d.kind === "APPROVED" && !d.voided).map(d => <option key={d.id} value={d.id}>Decision #{d.id} · {d.details?.donor?.capturedName} · {d.details?.decisionDate}</option>)}</SearchableSelect></label></>}
          {form.action !== "decision" && <label>Reason<textarea required maxLength={1000} value={form.reason} onChange={e => change("reason", e.target.value)} /></label>}
          {(blocked || stale) && <ErrorState>Review the refreshed family and retained history. Cancel if your command already succeeded. To retry deliberately, confirm review below.</ErrorState>}
          {(blocked || stale) && <ActionButton type="button" disabled={loading || !history} onClick={() => { setForm(f => ({ ...f, expectedFamilyRevision: family?.revision, expectedSourceRevision: current.contentRevision })); setBlocked(false); setError(""); }}>I reviewed state and history; use current revision</ActionButton>}

        </fieldset></StepEditor>}
      {!family && <>
        <WorkflowStep number={2} title="Record donor decisions" description="Record the donor’s decision and exact supporting document versions, separately from internal budget approval."><p>Available after creating a planning revision in step 1. Record decisions against the relevant approved budget in its revision family.</p></WorkflowStep>
        <WorkflowStep number={3} title="Choose the current plan" description="Select the approved revision and its governing donor approval for planning displays. Selection alone grants no funding capacity."><p>Create the revision family first, then obtain internal approval and record the governing donor approval before selecting the current plan.</p></WorkflowStep>
        <WorkflowStep number={4} title="Activate financial execution" description="Review shared cost ceilings and retained obligations before explicitly activating an eligible revised plan."><p>Available once a revision family exists. Activation has separate eligibility checks; creating or selecting a plan does not activate it automatically.</p></WorkflowStep>
      </>}
      {family && <><WorkflowStep number={2} title="Record donor decisions" description="Record the selected donor’s approval, rejection or addendum and any exact supporting versions. This is separate from internal budget approval and does not represent every financier’s agreement.">{!form && editor && approved && <ActionButton disabled={disabled || loading} onClick={() => open("decision")}>Record donor decision / addendum</ActionButton>}<h4>Recorded donor decisions and addenda</h4>{!decisions.length && <p>No donor decisions recorded.</p>}{decisions.map(d => <RecordCard mode="static" className={styles.card} key={d.id}><strong>Decision #{d.id} · {words(d.kind)} · {budgetReference(d.budgetId)}{d.voided ? " · Voided" : ""}</strong><p>{d.details?.donor?.capturedName} · {d.details?.decisionDate} · Reference: {d.details?.reference || "None"}</p><p>{d.details?.explanation}</p><p className={styles.hint}>Recorded {d.occurredAt} by {d.actor?.username}{d.details?.correctionOfDecisionId ? ` · Corrects decision #${d.details.correctionOfDecisionId}` : ""}</p>{(d.issues || []).map((issue, i) => <AttentionNotice key={i}>{issue.message}</AttentionNotice>)}{(d.currentEvidence || []).map(doc => <p key={doc.documentId}><DocumentLabel>{doc.capturedName}</DocumentLabel> · Document #{doc.documentId} <ActionButton disabled={!doc.downloadEligible || busy} onClick={async () => { try { await downloadDocument(doc.documentId, authFetch); } catch (err) { setError(err.message); } }}>{doc.downloadEligible ? "Download" : "Unavailable"}</ActionButton></p>)}{!d.voided && !form && <div data-action-group="section" className={styles.actions}>{editor && <><ActionButton disabled={disabled || loading} onClick={() => open("add", d)}>Add evidence #{d.id} · {d.details?.donor?.capturedName || "Name unavailable"}</ActionButton><ActionButton disabled={disabled || loading || !d.currentEvidence?.length} onClick={() => open("remove", d)}>Remove evidence #{d.id} · {d.details?.donor?.capturedName || "Name unavailable"}</ActionButton></>}{admin && <><ActionButton disabled={disabled || loading} onClick={() => open("correct", d)}>Correct decision #{d.id} · {d.details?.donor?.capturedName || "Name unavailable"}</ActionButton><ActionButton disabled={disabled || loading} onClick={() => open("void", d)}>Void decision #{d.id} · {d.details?.donor?.capturedName || "Name unavailable"}</ActionButton></>}</div>}</RecordCard>)}
        </WorkflowStep><WorkflowStep number={3} title="Choose the current plan" description="Select the approved revision and its governing donor approval for planning displays. Selection alone grants no funding capacity."><p>Current plan: {family.currentPlanBudgetId ? budgetReference(family.currentPlanBudgetId) : "Not selected"}</p>{!form && reviewer && approved && <ActionButton disabled={disabled || loading} onClick={() => open("select")}>Select as current plan</ActionButton>}</WorkflowStep>
        <WorkflowStep number={4} title="Activate financial execution" description="Request and review a fresh activation preview, including shared cost ceilings and retained obligations. Confirm explicitly when eligible. Funding assignments are separate decisions, and receipts or payments add no capacity."><BudgetExecution familyId={family.id} budgetId={budget.id} budgets={members} disabled={disabled || Boolean(form)} refreshKey={refresh} /></WorkflowStep>
        <h4>Retained family history</h4><HistoryIntro>Review the recorded revision-family decisions and their saved context. Planning selection, donor decisions and execution remain distinct.</HistoryIntro><HistoryTimeline>{history?.content.map(event => <HistoryEntry key={event.id} title={words(event.kind)} at={event.occurredAt} actor={event.actor?.username || "Actor not recorded"} context={<>{budgetReference(event.budgetId)} (current budget label) · Revision {event.revision}</>} references={<><p>Entry #{event.id}</p><HistoryDetails details={event.details} /></>} />)}</HistoryTimeline><HistoryPagination page={page} totalPages={history?.totalPages} totalElements={history?.totalElements} onPage={setPage} disabled={loading} />
      </>}
    </>}
  </div>;
}
function HistoryDetails({ details }) {
  if (details == null) return <span>Not set</span>;
  if (typeof details !== "object") return <span>{String(details)}</span>;
  if (Array.isArray(details)) return <ul>{details.map((entry, i) => <li key={i}><HistoryDetails details={entry} /></li>)}</ul>;
  return <DetailsGrid className={styles.fields}>{Object.entries(details).filter(([key]) => key !== "version").map(([key, value]) => <React.Fragment key={key}><dt>{key.replace(/([A-Z])/g, " $1")}</dt><dd>{isRecordReference(key) && (value == null || typeof value !== "object") ? <RecordReference field={key} value={value} record={details} /> : <HistoryDetails details={value} />}</dd></React.Fragment>)}</DetailsGrid>;
}
export default function BudgetRevisions(props) {
  const [opened, setOpened] = useState(false);
  return <details className={styles.section} data-record-disclosure="true" onToggle={e => { if (e.currentTarget.open) setOpened(true); }}><summary>Revisions & donor decisions · {budgetOptionLabel(props.budget)}<span className="expanded-record-label">Expanded</span></summary>{opened && <RevisionPanel {...props} />}</details>;
}
