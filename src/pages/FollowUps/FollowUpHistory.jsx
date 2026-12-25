import DocumentLabel from "../../components/DocumentLabel/DocumentLabel";
import { HistoryChange, HistorySnapshots } from "../../components/ActivityHistory/HistoryComparison";
import DetailsGrid from "../../components/DetailsGrid/DetailsGrid";
import { LoadingState, ErrorState, EmptyState } from "../../components/ReadState/ReadState";
import ActionButton from "../../components/ActionButton/ActionButton";
import RecordReference from "../../components/RecordReference/RecordReference";
import { HistoryPagination, HistoryTimeline, HistoryEntry } from "../../components/ActivityHistory/ActivityHistory";
import React, { useEffect, useState } from "react";
import { BASE_URL } from "../../config/api";
import { uploadTimeLabel, readDocumentError } from "../../utils/documentMetadata";
import styles from "./FollowUps.module.scss";

const actions = { CREATE: "Created", UPDATE: "Details changed", PROGRESS: "Progress changed", COMPLETE: "Completed", REOPEN: "Reopened", DELETE: "Deleted", RESTORE: "Restored", ATTACHMENT_ADDED: "Attachment added", ATTACHMENT_REMOVED: "Attachment removed" };
const labels = { completionNote: "Completion note", attachment: "Attachment", title: "Title", description: "Description", dueDate: "Deadline", assignee: "Responsible employee", status: "Status", workflowState: "Progress", completedAt: "Completed at", completedBy: "Completed by", isDeleted: "Deleted", deletedAt: "Deleted at", id: "Follow-up reference", projectId: "Project reference", revision: "Revision", createdAt: "Created at", createdBy: "Created by", updatedAt: "Changed at", updatedBy: "Changed by" };
const states = { TODO: "To do", IN_PROGRESS: "In progress", DONE: "Done", OPEN: "Open", COMPLETED: "Completed" };
function actionLabel(entry) {
  if (entry.action === "PROGRESS") {
    if (entry.after?.workflowState === "IN_PROGRESS") return "Started work";
    if (entry.after?.workflowState === "TODO") return "Returned to To do";
  }
  return actions[entry.action] || "Recorded change";
}
function valueLabel(key, value) {
  if (value == null || value === "") return "Not recorded";
  if (key === "attachment") return <DocumentLabel fileName={value.documentName}>{`${value.documentName || "Document"} · Version ${value.versionNumber ?? "unknown"} · Document #${value.documentId} · ${value.linked ? "Linked" : "Not linked"}`}</DocumentLabel>;
  if (key === "assignee") return value.displayName || `Employee #${value.employeeId} · Name unavailable`;
  if (key.endsWith("By")) return value.username || `User #${value.userId} · Name unavailable`;
  if (key.endsWith("At")) return uploadTimeLabel(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return ["status", "workflowState"].includes(key) && Object.prototype.hasOwnProperty.call(states, value) ? states[value] : String(value);
}
function Snapshot({ snapshot, task }) {
  if (!snapshot) return <p>No earlier state: this entry records creation.</p>;
  return <DetailsGrid className={styles.historyValues}>{Object.entries(snapshot).map(([key, value]) => <React.Fragment key={key}><dt>{labels[key] || key}</dt><dd>{["id", "projectId"].includes(key) ? <RecordReference field={key} value={value} record={snapshot} currentProject={{ id: task.projectId, projectName: task.projectName }} /> : valueLabel(key, value)}{value && typeof value === "object" && key !== "attachment" && <small> · Reference {value.employeeId ?? value.userId}</small>}</dd></React.Fragment>)}</DetailsGrid>;
}
export default function FollowUpHistory({ task, authFetch }) {
  const [paging, setPaging] = useState({ revision: task.revision, page: 0 });
  const page = paging.revision === task.revision ? paging.page : 0;
  const setPage = value => setPaging({ revision: task.revision, page: typeof value === "function" ? value(page) : value });
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    (async () => {
      try {
        const res = await authFetch(`${BASE_URL}/api/projects/${task.projectId}/follow-ups/${task.id}/history?page=${page}&size=20`, { signal: controller.signal, cache: "no-store" });
        if (!res.ok) throw new Error(await readDocumentError(res, "Could not load follow-up history."));
        const result = await res.json();
        if (!Array.isArray(result.content) || !["FROM_CREATION", "PARTIAL_LEGACY"].includes(result.coverage) || result.followUpId !== task.id || result.projectId !== task.projectId) throw new Error("Could not read follow-up history.");
        if (!controller.signal.aborted) {
          if (page > 0 && !result.content.length) { setPaging({ revision: task.revision, page: 0 }); return; }
          setData(result);
        }
      } catch (err) { if (!controller.signal.aborted) setError(err.message); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [authFetch, task.id, task.projectId, task.revision, page, attempt]);
  return <section aria-label="Follow-up history" className={styles.history}>
    <h4>Activity history</h4>
    <p className={styles.muted}>Newest changes first. Expand an entry to see what changed.</p>
    {loading && !data && <LoadingState>Loading history…</LoadingState>}
    {error && <ErrorState as="div" ><p>{error} {data ? "Showing the previously loaded history." : "History is unavailable; this does not mean there were no changes."}</p><ActionButton type="button" onClick={() => setAttempt(v => v + 1)}>Retry history</ActionButton></ErrorState>}
    {data && <>
      {data.coverage === "PARTIAL_LEGACY" && <p className={styles.historyNotice}>Detailed history is available from the introduction of this feature. Earlier changes are not available.</p>}
      {data.coverage === "FROM_CREATION" && <p className={styles.muted}>History recorded from creation.</p>}
      {!data.content.length && <EmptyState>No detailed changes have yet been recorded.</EmptyState>}
      <HistoryTimeline>{data.content.map(entry => <HistoryEntry key={entry.id} title={actionLabel(entry)} at={entry.occurredAt} actor={entry.actor?.employeeName || entry.actor?.username || (entry.actor?.employeeId ? `Employee #${entry.actor.employeeId} · Name unavailable` : `User #${entry.actor?.userId} · Name unavailable`)} metadata={<>Account: {entry.actor?.username || `User #${entry.actor?.userId} · Name unavailable`} · Revision {entry.revision}</>} references={<><p>Entry #{entry.id} · Account #{entry.actor?.userId}{entry.actor?.employeeId != null ? ` · Employee #${entry.actor.employeeId}` : " · No employee attribution recorded"}</p><HistorySnapshots before={<Snapshot snapshot={entry.before} task={task} />} after={<Snapshot snapshot={entry.after} task={task} />} /></>}>
          {(entry.changedFields || []).map(field => <HistoryChange key={field} label={labels[field] || field} hasBefore={Boolean(entry.before)} before={valueLabel(field, entry.before?.[field])} after={valueLabel(field, entry.after?.[field])} afterLabel={entry.before ? "After" : "Initial value"} />)}
</HistoryEntry>)}
      {data.coverage === "PARTIAL_LEGACY" && task.createdAt && data.page >= Math.max(0, data.totalPages - 1) && <li key="legacy-creation">
        <strong>Created · from existing record</strong>
        <p className={styles.muted}>{uploadTimeLabel(task.createdAt)} · {task.createdBy?.username || (task.createdBy?.userId ? `User #${task.createdBy.userId} · Name unavailable` : "Creator not recorded")}</p>
      </li>}
      </HistoryTimeline>
      <HistoryPagination displayedPage={data.page} page={page} totalPages={data?.totalPages} totalElements={data?.totalElements} onPage={setPage} disabled={loading} />
    </>}
  </section>;
}
