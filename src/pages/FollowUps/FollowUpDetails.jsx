import DetailsGrid from "../../components/DetailsGrid/DetailsGrid";
import RecordActivity from "../../components/RecordActivity/RecordActivity";
import FollowUpAttachments from "./FollowUpAttachments";
import FollowUpHistory from "./FollowUpHistory";
import React, { useState } from "react";
import styles from "./FollowUps.module.scss";


export default function FollowUpDetails({ task, authFetch, disabled, onAttachmentOperation, observation }) {
  const [expanded, setExpanded] = useState(false);
  return <>
      <DetailsGrid className={styles.taskDetails}>
        <dt>Responsible employee</dt><dd>{task.assignee?.displayName || "Unavailable"}</dd>
        <dt>Deadline</dt><dd>{task.dueDate}</dd>
        <dt>Description</dt><dd className={styles.description}>{task.description || "No description recorded."}</dd>
      </DetailsGrid>
    {authFetch && Number.isInteger(task.attachmentCount) && <FollowUpAttachments task={task} authFetch={authFetch} disabled={disabled} onOperation={onAttachmentOperation} observation={observation} />}
    {authFetch && <RecordActivity title="History" expanded={expanded} onExpandedChange={setExpanded}>
      {expanded && <FollowUpHistory key={`${task.projectId}-${task.id}`} task={task} authFetch={authFetch} />}
    </RecordActivity>}</>;
}
