import { ErrorState } from "../../components/ReadState/ReadState";
import GuidanceNote from "../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../components/ActionButton/ActionButton";
import StepEditor from "../../components/StepEditor/StepEditor";
import React, { useRef, useState } from "react";
import { EvidencePicker, TaskPicker } from "../Management/ManagementViews";
import { ApprovalBasisPicker, ReportDecisions } from "./TravelReportViews";
import TravelActionIcon, { approvalStyle } from "./TravelActionIcon";
import { reportPayload, reportTitles } from "./travelReportApi";
import styles from "./Travel.module.scss";

const reportDescriptions = {
  create: "Choose the plan this report refers to, then record what happened, including actual dates and outcomes. Saving a draft does not submit it for review.",
  edit: "Record what happened during the trip, including actual dates, outcomes and differences from the selected plan. You can also correct the approval used by this report. Saving does not submit it for review.",
  basis: "Correct the plan this report refers to. Choose a retained approval or an unapproved plan and explain why it should replace the saved basis.",
  submit: "Send the saved report and its linked material for independent review. Submission freezes this account; it does not change travel approval or complete follow-ups.",
  accept: "Record your independent review of the submitted account. Acceptance does not verify outcomes or authorize travel or expenses.",
  return: "Explain what needs changing before the author resubmits the report. Returning it does not grant acceptance.",
  reopen: "Withdraw the current report acceptance so the account can be corrected and reviewed again. Earlier decisions remain in history.",
  delete: "Remove this report from active use while retaining its history. This does not delete the travel request.",
  restore: "Restore the retained report so work can continue. Previous acceptance is not reinstated.",
  evidence: "Choose an exact document version to support this report. Travel-request attachments are not copied automatically.",
  actions: "Link an existing follow-up relevant to this report. Linking does not complete the task.",
  "evidence-remove": "Remove a supporting-document link from this report and record the reason. The document and history remain available.",
  "actions-remove": "Remove a follow-up link from this report and record the reason. The task and history remain available.",
};

export default function TravelReportEditor({ form, setForm, endpoint, projectId, authFetch, refresh, today, busy, blocked, reviewRequired, reviewBlocked, onReview, onSave, onSaveBasis, canChangeBasis, onCancel }) {
  const [error, setError] = useState("");
  const { action, draft, record } = form;
  const initial = useRef({ action, draft: JSON.stringify(draft) });
  if (initial.current.action !== action) initial.current = { action, draft: JSON.stringify(draft) };
  const close = () => {
    const dirty = JSON.stringify(draft) !== (form.savedDraft ?? initial.current.draft) || !!(form.basisEditing && (form.basisDraft?.basisApprovalId || form.basisDraft?.reason));
    if (!dirty || window.confirm("Discard unfinished changes? Previously saved changes will remain.")) onCancel();
  };
  const update = (key, value) => setForm(f => ({ ...f, draft: { ...f.draft, [key]: value } }));
  const text = (key, title, required = false) => <label>{title}<textarea rows={3} required={required} value={draft[key] || ""} onChange={e => update(key, e.target.value)} /></label>;
  const styleAction = action === "accept" ? "approve" : action === "reopen" ? "return" : action;
  return <StepEditor title={reportTitles[action]} description={reportDescriptions[action]} onClose={close} busy={busy} actions={!["create", "edit"].includes(action) && <ActionButton type="submit" disabled={busy || blocked || reviewRequired} className={approvalStyle(styleAction, styles)}><TravelActionIcon action={styleAction} />Save {reportTitles[action].toLowerCase()}</ActionButton>} autosave={["create", "edit"].includes(action) ? { value: JSON.stringify(draft), saved: form.savedDraft, blocked: busy || blocked || reviewRequired || form.basisEditing, busy, paused: reviewRequired } : undefined} scrollKey={action} aria-label={reportTitles[action]} onSubmit={e => {
    e.preventDefault(); if (busy || blocked || reviewRequired || form.basisEditing) return;
    setError(""); try { onSave(reportPayload(form)); } catch (err) { setError(err.message); }
  }}>
      {action === "edit" && <section className={styles.reportActionGroup} aria-label="Approval used by this report">
        <div><h4>Approval used by this report</h4><p>{record?.planBasis?.kind === "RECORDED_APPROVAL" ? `Recorded approval #${record.planBasis.approvalId}` : "Unapproved plan observation"}</p><p>Selected the wrong approval? Change it here without closing the report editor. Your outcome and dates stay in this form.</p></div>
        {canChangeBasis && !form.basisEditing && <ActionButton type="button" disabled={blocked || reviewRequired} onClick={() => setForm(f => ({ ...f, basisEditing: true, basisDraft: { basisApprovalId: "", reason: "" } }))}>Change approval for this report</ActionButton>}
        {form.basisEditing && <div className={styles.inlineBasisEditor}>
          <p>Report text autosave is paused while choosing a replacement. Saving the approval change records its own history entry; it does not save unfinished report text.</p>
          <ApprovalBasisPicker endpoint={endpoint} authFetch={authFetch} refresh={refresh} currentBasis={record?.planBasis} value={form.basisDraft.basisApprovalId} onChange={value => setForm(f => ({ ...f, basisDraft: { ...f.basisDraft, basisApprovalId: value } }))} />
          <label>Reason for changing the report approval<textarea rows={2} maxLength={1000} value={form.basisDraft.reason} onChange={e => setForm(f => ({ ...f, basisDraft: { ...f.basisDraft, reason: e.target.value } }))} /></label>
          <div data-action-group="section" className={styles.actions}>
            <ActionButton type="button" disabled={busy || blocked || reviewRequired || !canChangeBasis || !form.basisDraft.basisApprovalId || !form.basisDraft.reason.trim()} onClick={() => { try { setError(""); onSaveBasis(reportPayload({ action: "basis", draft: form.basisDraft })); } catch (failure) { setError(failure.message); } }}>Save approval change</ActionButton>
            <ActionButton type="button" onClick={() => setForm(f => ({ ...f, basisEditing: false, basisDraft: undefined }))}>Cancel approval change</ActionButton>
          </div>
        </div>}
      </section>}
      {["edit", "basis", "return", "reopen", "delete", "restore", "evidence-remove", "actions-remove"].includes(action) && text("reason", "Report change reason", action !== "edit" || !!record?.currentSubmission)}
      {action === "edit" && !record?.currentSubmission && <p className={styles.muted}>A change reason is optional before the first report submission.</p>}
      {["create", "basis"].includes(action) && <ApprovalBasisPicker endpoint={endpoint} authFetch={authFetch} refresh={refresh} value={draft.basisApprovalId} onChange={value => update("basisApprovalId", value)} currentBasis={action === "basis" ? record?.planBasis : undefined} />}
      {["create", "edit"].includes(action) && <>
        <label>Reported outcome<select value={draft.outcome} onChange={e => update("outcome", e.target.value)}><option value="">Not assessed — draft</option><option value="COMPLETED">Completed travel</option><option value="PARTIALLY_COMPLETED">Partially completed — concluded but curtailed</option><option value="NOT_TAKEN">Not taken — no travel occurred</option></select></label>
        <GuidanceNote>Record actual dates yourself; planned dates are not proof of travel. Ongoing travel or unknown actual dates should remain a draft. For Not taken, explicitly clear both date fields.</GuidanceNote>
        <div className={styles.grid}>{[["actualDepartureDate", "Actual departure"], ["actualReturnDate", "Actual return"]].map(([key, title]) => <label key={key}>{title}<input type="date" min={key === "actualReturnDate" ? draft.actualDepartureDate || "1000-01-01" : "1000-01-01"} max={today} value={draft[key]} onChange={e => update(key, e.target.value)} /></label>)}</div>
        {text("outcomeSummary", "Outcome summary (required before submission)")}
        <label>Material differences from purpose, destination or scope<select value={draft.materialDifferences} onChange={e => update("materialDifferences", e.target.value)}><option value="">Not assessed</option><option value="false">No material differences</option><option value="true">Yes — explain below</option></select></label>
        {text("explanation", "Explanation of differences or exceptional authorization")}
        <GuidanceNote className={styles.muted}>Explain partial or untaken travel, changed dates, material differences, an unapproved or withdrawn basis, cancellation or approval recorded after departure. Partial and untaken outcomes require Yes for material differences. An incomplete draft can be saved; submission checks completeness.</GuidanceNote>
      </>}
      {action === "submit" && <>{text("note", "Report submission note (optional)")}<p>Submit the saved account and its current links for independent review. Submission freezes report content and associations; it does not change travel authorization or complete tasks.</p></>}
      {action === "accept" && <><ReportDecisions report={record} />{text("note", "Report review note", true)}<p>Accept report submission #{record.currentSubmission?.id}. You must be independent of the report creator, latest submitter and captured traveller, including their Employee identities. Acceptance is not verification of outcomes, travel authorization, expense approval or reconciliation.</p></>}
      {action === "return" && <p>Return report submission #{record.currentSubmission?.id} for changes without granting acceptance.</p>}
      {action === "reopen" && <p>Reopen acceptance #{record.currentAcceptance?.id}. Correction requires a reasoned edit, resubmission and a new independent acceptance. Earlier decisions remain in history.</p>}
      {action === "delete" && <p>Delete this draft or returned report from active use. History is retained; a second report cannot replace it.</p>}
      {action === "restore" && <p>Restore the same report in its nonaccepted state. This does not reinstate acceptance.</p>}
      {action === "actions" && <TaskPicker projectId={projectId} authFetch={authFetch} refresh={refresh} selected={draft.followUp} onSelect={value => update("followUp", value)} />}
      {action === "evidence" && <EvidencePicker projectId={projectId} authFetch={authFetch} refresh={refresh} selected={draft.documentId} onSelect={value => update("documentId", value)} />}
      {["actions", "evidence"].includes(action) && record?.state === "ACCEPTED" && <p>This is a late association, outside the accepted submission. Acceptance will not be rewritten.</p>}
      {action.endsWith("-remove") && <p>Remove association #{form.link.id} · {form.link.capturedTitle || form.link.capturedName || "Name unavailable"}. The document or task and retained history remain.</p>}


      {error && <ErrorState>{error}</ErrorState>}{form.error && <ErrorState>{form.error}</ErrorState>}
      {reviewRequired && <ErrorState as="div" ><p>Draft retained. Review the refreshed report, travel request, links and report history. Check whether the intended change already succeeded before enabling an explicit retry. Nothing is retried automatically.</p><ActionButton type="button" disabled={reviewBlocked} onClick={onReview}>I reviewed report and travel state; use current revisions</ActionButton></ErrorState>}
      <p className={styles.muted}>Selected travel revision: {form.expectedTravelRevision}{form.expectedRevision != null ? ` · Report revision: ${form.expectedRevision}` : " · New report"}. Refreshing retains this draft and its original revisions until you explicitly review.</p>
  </StepEditor>;
}
