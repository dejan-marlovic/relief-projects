import RecordHeader from "../../../components/RecordHeader/RecordHeader";
import RecordCard, { RecordCardActions } from "../../../components/RecordCard/RecordCard";
import RecordListLabel from "../../../components/RecordListLabel/RecordListLabel";
import ActionButton, { RecordToggle } from "../../../components/ActionButton/ActionButton";
import RecordIcon from "../../../components/RecordIcon/RecordIcon";
import SearchableSelect from "../../../components/SearchableSelect/SearchableSelect";
import useScrollToEditor from "../../../hooks/useScrollToEditor";
import { Link, useNavigate } from "react-router-dom";
import { useUnsavedChanges } from "../../../context/UnsavedChangesContext";
import { createAuthFetch } from "../../../utils/http";
import OrganisationReviews from "../../OrganisationAssessment/OrganisationReviews";
// src/pages/Organizations/Organization/Organization.jsx
import React, { useEffect, useMemo, useState } from "react";
import { BASE_URL } from "../../../config/api";
import styles from "./Organization.module.scss";
import {
  FiEdit,
  FiTrash2,
  FiSave,
  FiX,
} from "react-icons/fi";
import BankDetails from "./BankDetails";
import AddressDetails from "./AddressDetails";

const Organization = ({
  saving = false,
  editingLocked = false,
  link, // { id, projectId, organizationId, organizationStatusId }
  isEditing,
  editedValues,
  onEdit,
  onChange,
  onSave,
  onCancel,
  onDelete,
  organizations = [], // [{id, name}]
  statuses = [], // [{id, organizationStatusName}]
  fieldErrors = {},
  canManage = false,
  canManageAddresses = false,
  canViewBankDetails = false,
  canManageBankDetails = false,
}) => {
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  const { confirmDiscardUnsavedChanges } = useUnsavedChanges();
  const [expanded, setExpanded] = useState(false);
  const [assessment, setAssessment] = useState("Loading assessment…");
  useEffect(() => {
    if (link.id === "new") return;
    const controller = new AbortController();
    authFetch(`${BASE_URL}/api/project-organizations/${link.id}/assessment`, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      const record = data.assessment;
      if (!controller.signal.aborted) setAssessment(!record ? "Not started" : record.deleted ? "Deleted assessment · history retained" : `${record.state?.replaceAll("_", " ").toLowerCase() || "Recorded"}${record.reviewRequired ? " · Review required" : ""}`);
    }).catch(() => { if (!controller.signal.aborted) setAssessment("Assessment status unavailable"); });
    return () => controller.abort();
  }, [authFetch, link.id]);
  const [showReviews, setShowReviews] = useState(false);
  const ev = editedValues || {};
  const isCreate = (link?.id ?? "") === "new";


  const [showBankDetails, setShowBankDetails] = useState(false);
  const [showAddressDetails, setShowAddressDetails] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onSave();
  };

  const toNum = (v) => (v === "" ? "" : Number(v));

  const getFieldError = (name) => fieldErrors?.[name];
  const hasError = (name) => Boolean(getFieldError(name));
  const inputClass = (name) =>
    `${styles.input} ${hasError(name) ? styles.inputError : ""}`;

  const FieldError = ({ name }) =>
    hasError(name) ? (
      <div className={styles.fieldError}>{getFieldError(name)}</div>
    ) : null;

  const selectOrg = () => (
    <>
      <SearchableSelect
        aria-label="Organization"
        disabled={saving}
        value={ev.organizationId ?? link.organizationId ?? ""}
        onChange={(e) => onChange("organizationId", toNum(e.target.value))}
        className={inputClass("organizationId")}
      >
        <option value="">Select organization</option>
        {organizations.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </SearchableSelect>
      <FieldError name="organizationId" />
    </>
  );

  const selectStatus = () => (
    <>
      <SearchableSelect
        aria-label="Role in this project"
        disabled={saving}
        value={ev.organizationStatusId ?? link.organizationStatusId ?? ""}
        onChange={(e) =>
          onChange("organizationStatusId", toNum(e.target.value))
        }
        className={inputClass("organizationStatusId")}
      >
        <option value="">Select role</option>
        {statuses.map((s) => (
          <option key={s.id} value={s.id}>
            {s.organizationStatusName}
          </option>
        ))}
      </SearchableSelect>
      <FieldError name="organizationStatusId" />
    </>
  );

  const orgName = (id) =>
    organizations.find((o) => o.id === id)?.name || (id == null ? "-" : `Name unavailable · Reference ${id}`);

  const statusName = (id) =>
    statuses.find((s) => s.id === id)?.organizationStatusName || (id == null ? "-" : `Name unavailable · Reference ${id}`);

  const editorRef = useScrollToEditor(expanded || isEditing, undefined, isEditing, "Organisation relationship editor");
  const open = expanded || isEditing;
  return <RecordCard as="article"  data-mobile-tile={isCreate ? "New organization" : orgName(link.organizationId)} ref={editorRef} tabIndex={-1} className={styles.relationshipCard}>
    {!isCreate && <RecordListLabel toggle={!isEditing && <RecordToggle expanded={open} onClick={() => { if (open && !confirmDiscardUnsavedChanges()) return; setExpanded(!open); }}>{open ? "Hide details" : "Show details"}</RecordToggle>} type="organization">Organisation</RecordListLabel>}
    <RecordHeader as="header" className={styles.cardHeader}>
      <div><h3>{isCreate ? "Add organisation to this project" : orgName(link.organizationId)}</h3>
        {!isCreate && <p><strong>Role in this project:</strong> {statusName(link.organizationStatusId)}</p>}
        {!isCreate && <p>Assessment: {assessment}</p>}
      </div>
      <RecordCardActions as="div" placement="section" className={styles.cardActions}>
        {!isCreate && <Link to={`/organisation-assessments/${link.id}`} onClick={e => { if (!confirmDiscardUnsavedChanges()) e.preventDefault(); }}><RecordIcon type="open" />Open assessment</Link>}
      </RecordCardActions>
    </RecordHeader>
    {open && <RecordCard as="div" variant="detail" viewing type="organization" label={<> Organisation </>} className={styles.cardBody}  data-record-inset="true">
      <section data-mobile-tile="Project relationship" data-purpose-tile="section"><h4>Project relationship</h4><p>This role belongs to the selected project. An organisation can have other roles in other projects.</p>
        {isEditing ? <>
          <label>Organisation{selectOrg()}</label><label>Role in this project{selectStatus()}</label>
          <RecordCardActions as="div" placement="section" className={styles.cardActions}>
            {canManage && isCreate && <ActionButton type="button" disabled={saving} onClick={submit} aria-label="Save"><FiSave /> Add relationship</ActionButton>}
            <ActionButton type="button" disabled={saving} onClick={onCancel}><FiX />{isCreate ? "Cancel" : "Done editing"}</ActionButton>
          </RecordCardActions>
        </> : null}
        <RecordCardActions as="div" placement="section" className={styles.relationshipActions}>
          {!isEditing && canManage && <ActionButton editorBlocked={Boolean(editingLocked)} type="button" disabled={saving || editingLocked} onClick={onEdit} aria-label="Edit"><FiEdit /> Edit relationship</ActionButton>}
          {!isCreate && <ActionButton type="button" onClick={() => setShowReviews(v => !v)} aria-expanded={showReviews}>Assessments across projects and roles</ActionButton>}
        </RecordCardActions>
        {!isCreate && showReviews && <div className={styles.reviewsPanel}><OrganisationReviews organizationId={link.organizationId} authFetch={authFetch} /></div>}
      </section>
      {!isCreate && link.organizationId && <section data-mobile-tile="Addresses" data-purpose-tile="section"><h4>Addresses</h4><p>Addresses belong to the organisation and are shared across its projects.</p>
        <ActionButton type="button" aria-expanded={showAddressDetails} onClick={() => { if (showAddressDetails && !confirmDiscardUnsavedChanges()) return; setShowAddressDetails(v => !v); }}>{showAddressDetails ? "Hide address details" : "Show address details"}</ActionButton>
        {showAddressDetails && <AddressDetails organizationId={link.organizationId} canManage={canManageAddresses} />}
      </section>}
      {!isCreate && link.organizationId && canViewBankDetails && <section data-mobile-tile="Bank details" data-purpose-tile="section"><h4>Bank details</h4><p>Bank details belong to the organisation and are shared across its projects. Recording them does not authorise a payment.</p>
        <ActionButton type="button" aria-expanded={showBankDetails} onClick={() => { if (showBankDetails && !confirmDiscardUnsavedChanges()) return; setShowBankDetails(v => !v); }}>{showBankDetails ? "Hide bank details" : "Show bank details"}</ActionButton>
        {showBankDetails && <BankDetails organizationId={link.organizationId} canManage={canManageBankDetails} />}
      </section>}
      {!isCreate && canManage && <footer className={styles.removal}><RecordCardActions as="span" placement="section"><ActionButton editorBlocked={Boolean(editingLocked)} type="button" disabled={saving || editingLocked} onClick={() => onDelete(link.id)} aria-label="Delete organization relation"><FiTrash2 /> Remove from this project</ActionButton></RecordCardActions><small>Removes this project relationship, not the organisation itself.</small></footer>}
    </RecordCard>}
  </RecordCard>;
};
export default Organization;
