import DecisionPanel from "../../components/DecisionPanel/DecisionPanel";
import DetailsGrid from "../../components/DetailsGrid/DetailsGrid";
import { EmptyState } from "../../components/ReadState/ReadState";
import GuidanceNote from "../../components/GuidanceNote/GuidanceNote";
import { HistoryTimeline, SnapshotHistoryEntry } from "../../components/ActivityHistory/ActivityHistory";
import { uploadTimeLabel } from "../../utils/documentMetadata";
import React, { useId, useState } from "react";
import { Attribution, HistorySnapshot, Pagination, ReadState } from "../Results/ResultViews";
import { HistoryIntro } from "../../components/Workflow/Workflow";
import { label, useTravelRead } from "./travelApi";
import styles from "./Travel.module.scss";
import pickerStyles from "./ApprovalBasisPicker.module.scss";

export function ReportBasis({ basis }) {
  if (!basis) return <p>No captured plan basis.</p>;
  return <section aria-label="Captured report plan"><h4>Captured report plan</h4>
    <p><strong>{basis.kind === "RECORDED_APPROVAL" ? `Recorded approval #${basis.approvalId}` : "Unapproved plan observation"}</strong></p>
    <DetailsGrid className={styles.snapshot}><dt>Traveller</dt><dd>{basis.traveller?.displayName} (#{basis.traveller?.employeeId})</dd><dt>Purpose</dt><dd>{basis.purpose}</dd><dt>Destination</dt><dd>{basis.destination}</dd><dt>Captured planned dates</dt><dd>{basis.departureDate} through {basis.returnDate}</dd></DetailsGrid>
    {basis.approvalRecordedAt && <p>Approval recorded {uploadTimeLabel(basis.approvalRecordedAt)}</p>}
    <GuidanceNote className={styles.muted}>This saved basis stays separate from the live travel plan and the actual account. Reporting does not grant retrospective travel approval.</GuidanceNote>
  </section>;
}
export function ReportAccount({ report }) {
  return <section aria-label="Reported travel outcome"><h4>Reported outcome: {report.outcome ? label(report.outcome) : "Not assessed"}</h4>
    <p>Actual dates: {report.actualDepartureDate || "Unknown"} through {report.actualReturnDate || "Unknown"}</p>
    <p className={styles.text}>{report.outcomeSummary || "No outcome summary recorded."}</p>
    <p>Material differences: {report.materialDifferences == null ? "Not assessed" : report.materialDifferences ? "Yes" : "No"}</p>
    {report.explanation && <p className={styles.text}>Explanation: {report.explanation}</p>}
  </section>;
}
export function ReportDecisions({ report }) {
  return <>{[["Report submission", report.currentSubmission], ["Report acceptance", report.currentAcceptance]].map(([title, decision]) => decision && <DecisionPanel title={<>{title} #{decision.id}</>} attribution={<Attribution at={decision.recordedAt} actor={decision.actor} />} key={title} className={styles.panel} aria-label={title}>

    {decision.actor?.employeeName && <p>Employee: {decision.actor.employeeName} (#{decision.actor.employeeId})</p>}
    <p className={styles.text}>{decision.note}</p>
    <details open={report.state === "SUBMITTED"}><summary>Frozen report, plan and submitted links</summary><HistorySnapshot value={decision.basis} /></details>
    <details><summary>Authorization observed at this report decision</summary><HistorySnapshot value={decision.authorizationObservation} /></details>
    {decision.observedEvidence && <details><summary>Evidence availability observed at acceptance</summary><HistorySnapshot value={decision.observedEvidence} /></details>}
  </DecisionPanel>)}</>;
}
export function ReportHistory({ endpoint, authFetch, refresh }) {
  const [page, setPage] = useState(0);
  const state = useTravelRead(authFetch, `${endpoint}/history?page=${page}&size=20`, refresh);
  return <section aria-label="Retained report history" className={styles.panel}><h3>Report history</h3>
    <HistoryIntro>Newest first. Report edits, submissions, acceptance and corrections are retained separately from travel authorization history.</HistoryIntro>
    <ReadState state={state} /><HistoryTimeline>{state.data?.content?.map(event => <SnapshotHistoryEntry key={event.id} event={event} title={label(event.action)} Snapshot={HistorySnapshot} />)}</HistoryTimeline>
    {state.data?.content?.length === 0 && <EmptyState>No report history on this page.</EmptyState>}<Pagination history data={state.data} page={page} setPage={setPage} label="report history" disabled={state.loading} />
  </section>;
}

export function ApprovalBasisPicker({ endpoint, authFetch, refresh, value, onChange, currentBasis }) {
  const basisGroup = useId();
  const [page, setPage] = useState(0);
  const state = useTravelRead(authFetch, `${endpoint}/history?page=${page}&size=20`, refresh);
  const approvals = state.data?.content?.filter(event => event.action === "APPROVE") || [];
  return <section className={pickerStyles.picker} aria-label="Choose report plan basis">
    <h4>Choose the plan this report refers to</h4>
    <p>Choose one retained approval, or explicitly use the current plan without approval. Inspect the recorded details before choosing; an older approval may have been withdrawn.</p>
    {currentBasis && <div className={pickerStyles.selection}><strong>Currently saved basis</strong><p>{currentBasis.kind === "RECORDED_APPROVAL" ? `Recorded approval #${currentBasis.approvalId}` : "Unapproved plan observation"}</p><p>It stays saved until you choose a replacement and save the change below.</p></div>}
    <div className={pickerStyles.selection} role="status"><strong>{currentBasis ? "Replacement selection" : "Selected basis"}</strong><p>{value === "" ? (currentBasis ? "No replacement chosen — the saved basis is unchanged." : "Choose an option below. Nothing is selected automatically.") : value === "unapproved" ? "Unapproved plan observation" : `Recorded approval #${value}`}</p></div>
    <fieldset className={pickerStyles.group}><legend>Retained approvals</legend>
      <p>Each option is a separate recorded decision. The date and reviewer help distinguish repeated approvals. Selecting an option does not approve travel.</p>
      <ReadState state={state} />{approvals.map(event => <article key={event.id} className={pickerStyles.choice} data-selected={String(value) === String(event.id)}>
        <label><input type="radio" name={basisGroup} checked={String(value) === String(event.id)} onChange={() => onChange(String(event.id))} /><strong>Use retained approval #{event.id}</strong></label>
        <div className={pickerStyles.choiceBody}><Attribution at={event.occurredAt} actor={event.actor} />
          <details><summary>Inspect retained approval #{event.id}</summary><HistorySnapshot value={event.after} /></details>
        </div>
      </article>)}{state.data && !approvals.length && <EmptyState>No approvals on this history page. Check earlier pages or explicitly choose the unapproved observation.</EmptyState>}
      <div className={pickerStyles.pagination}><Pagination data={state.data} page={page} setPage={setPage} label="approval history" disabled={state.loading} /></div>
    </fieldset>
    <fieldset className={pickerStyles.group}><legend>Alternative: no approval basis</legend>
      <label className={pickerStyles.choice}><input type="radio" name={basisGroup} checked={value === "unapproved"} onChange={() => onChange("unapproved")} /><strong>Use current plan as an unapproved observation</strong></label>
      <p>This captures the live plan without treating it as approved. Explain this choice in the report; it does not grant retrospective authorization.</p>
    </fieldset>
  </section>;
}
