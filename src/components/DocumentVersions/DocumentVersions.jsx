import FileTypeIcon from "../FileTypeIcon/FileTypeIcon";
import useHistoryReveal from "../../hooks/useHistoryReveal";
import { UploadDropzone } from "../UploadAndAttach/UploadAndAttach";
import GuidanceNote from "../GuidanceNote/GuidanceNote";
import RecordCard from "../RecordCard/RecordCard";
import ActionButton from "../ActionButton/ActionButton";
import DocumentLabel from "../DocumentLabel/DocumentLabel";
import SearchableSelect from "../SearchableSelect/SearchableSelect";
import { HistoryTimeline, HistoryEntry } from "../ActivityHistory/ActivityHistory";
import StepEditor from "../StepEditor/StepEditor";
import { FiUploadCloud } from "react-icons/fi";
import useAutomaticRefresh from "../../hooks/useAutomaticRefresh";
import { useUnsavedChange, useUnsavedChanges } from "../../context/UnsavedChangesContext";
import useTransientMessage from "../../hooks/useTransientMessage";
import React, { useEffect, useRef, useState } from "react";
import { BASE_URL } from "../../config/api";
import { readDocumentError, uploaderLabel } from "../../utils/documentMetadata";
import DocumentStatus, { statusLabel } from "../DocumentStatus/DocumentStatus";
import ErrorBanner from "../ErrorBanner/ErrorBanner";
import styles from "../../pages/Documents/Documents.module.scss";

export default function DocumentVersions({ document, authFetch, categories, canEdit, canDelete, onDownload, downloading, revision, onChanged, onClose, validateFile }) {
  const historyRef = useHistoryReveal(document);
  const [chain, setChain] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [replacement, setReplacement] = useState(null);
  const [message, setMessage] = useTransientMessage("");
  const { hasUnsavedChanges, confirmDiscardUnsavedChanges } = useUnsavedChanges();
  useUnsavedChange(`document-replacement-${document.id}`, !!replacement || busy);
  useAutomaticRefresh(() => setRefresh(value => value + 1), loading || busy || !!replacement || hasUnsavedChanges);
  const replacementInput = useRef(null);
  const [dragging, setDragging] = useState(false);
  const chooseReplacement = files => {
    if (busy || !replacement || !files?.length) return;
    if (files.length !== 1) { setError("Choose one replacement file at a time."); return; }
    const validation = validateFile(files[0]);
    if (validation) { setError(validation); return; }
    setError("");
    setReplacement(current => ({ ...current, file: files[0] }));
  };
  const alive = useRef(true);
  const mutation = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    (async () => {
      try {
        const res = await authFetch(`${BASE_URL}/api/documents/${document.id}/versions`, { signal: controller.signal });
        if (!res.ok) throw new Error(await readDocumentError(res, "Could not load version history."));
        const data = await res.json();
        if (!Array.isArray(data.versions)) throw new Error("Version history is unavailable. Update the backend and retry.");
        if (!controller.signal.aborted) setChain(data);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      } finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [document.id, authFetch, revision, refresh]);

  const refreshViews = () => { setRefresh((value) => value + 1); onChanged(); };
  const replace = async (event) => {
    event.preventDefault();
    if (!canEdit || mutation.current || !replacement) return;
    const validation = validateFile(replacement.file);
    if (validation) { setError(validation); return; }
    mutation.current = true;
    setBusy(true); setError(""); setMessage("");
    let receivedResponse = false;
    try {
      const body = new FormData();
      body.append("file", replacement.file);
      body.append("status", replacement.status);
      const reason = replacement.reason.trim();
      if (reason) body.append("replacementReason", reason);
      if (replacement.category) body.append("category", replacement.category);
      if (replacement.date) body.append("documentDate", replacement.date);
      const res = await authFetch(`${BASE_URL}/api/documents/${replacement.id}/replace`, { method: "POST", body });
      receivedResponse = true;
      if (!res.ok) {
        const reason = await readDocumentError(res, "Replacement upload failed.");
        if (alive.current && ([404, 409].includes(res.status) || res.status >= 500)) { setReplacement(null); refreshViews(); }
        throw new Error(reason);
      }
      if (alive.current) { setReplacement(null); setMessage("Replacement uploaded. The previous version is retained."); refreshViews(); }
    } catch (err) {
      if (alive.current) {
        if (!receivedResponse) { setReplacement(null); refreshViews(); }
        setError(receivedResponse ? err.message : "The upload outcome could not be confirmed. Refresh version history and check the current version before trying again.");
      }
    }
    finally { mutation.current = false; if (alive.current) setBusy(false); }
  };

  const changeDeletion = async (version) => {
    if (!canDelete || mutation.current) return;
    const restoring = version.isDeleted === true;
    const warning = restoring ? "Restore this version? Its position in the version history will not change."
      : version.isCurrent ? "Delete the current version? Older versions will not become current." : "Delete this historical version? Its history link will be retained.";
    if (!window.confirm(warning)) return;
    mutation.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const res = await authFetch(`${BASE_URL}/api/documents/${version.id}${restoring ? "/restore" : ""}`, { method: restoring ? "PUT" : "DELETE" });
      if (!res.ok) throw new Error(await readDocumentError(res, "Could not change document availability."));
      if (alive.current) { setReplacement(null); refreshViews(); }
    } catch (err) { if (alive.current) { setError(err.message); refreshViews(); } }
    finally { mutation.current = false; if (alive.current) setBusy(false); }
  };

  return <RecordCard as="section" mode="workspace" viewing type="document" label="Document"
    toggleLabel="Close history" toggleProps={{ disabled: busy, onClick: () => { if (confirmDiscardUnsavedChanges()) onClose(); } }}
    ref={historyRef} tabIndex={-1} className={styles.metadataEditor} aria-label="Document version history">
    <div data-action-group="section" className={styles.docActions}><h3>Version history · {document.documentName}</h3>{error && <ActionButton type="button" className={styles.downloadLink} disabled={busy || loading} onClick={() => setRefresh(value => value + 1)}>Retry loading history</ActionButton>}</div>
    <GuidanceNote className={styles.infoText}>Follow this document’s replacement chain. Each entry is an exact version with its own upload attribution and download. Upload a replacement from the current version; existing evidence links continue to reference the version originally selected. Final is a document label, not approval or proof of signing. Earlier versions are read-only.</GuidanceNote>
    {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}
    {message && <p role="status">{message}</p>}
    {loading && !chain && <p>Loading version history…</p>}
    {chain?.currentDocumentDeleted && <p role="status">The current version is deleted. There is no active current version; older versions have not been promoted.</p>}
    {chain && <HistoryTimeline>{chain.versions.map((version) => <HistoryEntry key={version.id} title={<DocumentLabel fileName={version.documentName}>{`Version ${version.versionNumber} · ${version.documentName}`}</DocumentLabel>} at={version.uploadedAt} actor={uploaderLabel(version)}>
      <div className={styles.docInfo}>
        <span>{statusLabel(version.status)} · {version.isCurrent ? "Current version" : "Historical version"} · {version.isDeleted === true ? "Deleted" : version.isDeleted === false ? "Active" : "Availability unknown"}</span>
        <span className={styles.uploadedBy}>{categories.find((item) => item.id === version.category)?.label || version.category} · Document date: {version.documentDate || "Unknown"}</span>
        {version.replacementReason && <p className={styles.replacementReason}><strong>Replacement reason</strong>{version.replacementReason}</p>}
      </div>
      <div data-action-group="section" className={styles.docActions}>
        {version.isDeleted === false && <ActionButton type="button" className={styles.downloadLink} disabled={downloading.includes(version.id)} onClick={() => onDownload(version.id)}>Download version {version.versionNumber}</ActionButton>}
        {canEdit && version.isCurrent === true && version.isDeleted === false && <ActionButton type="button" className={styles.downloadLink} disabled={busy || !categories.length} onClick={() => { setError(""); setReplacement({ id: version.id, name: version.documentName, category: "", date: "", status: "DRAFT", reason: "", file: null }); }}>Upload replacement</ActionButton>}
        {canDelete && typeof version.isDeleted === "boolean" && <ActionButton type="button" className={styles.downloadLink} disabled={busy} onClick={() => changeDeletion(version)}>{version.isDeleted ? "Restore" : "Delete"} version {version.versionNumber}</ActionButton>}
      </div>
    </HistoryEntry>)}</HistoryTimeline>}
    {replacement && <StepEditor title={<>Replace {replacement.name}</>} description="Upload a replacement as a new document version. The earlier version remains in the retained history." heading={<h4>Replace {replacement.name}</h4>} footer={<><ActionButton type="submit" className={styles.downloadLink} disabled={busy}>{busy ? "Uploading…" : "Save replacement"}</ActionButton><ActionButton type="button" className={styles.downloadLink} disabled={busy} onClick={() => setReplacement(null)}>Close editor</ActionButton></>} onSubmit={replace} className={styles.metadataEditor}>

      <GuidanceNote className={styles.infoText}>This creates a new version. Category is inherited unless changed; document date starts empty and status starts as Draft.</GuidanceNote>
      <div className={styles.metadataControls}>
        <label>Replacement category<SearchableSelect disabled={busy} value={replacement.category} onChange={(e) => setReplacement({ ...replacement, category: e.target.value })}><option value="">Inherit current category</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</SearchableSelect></label>
        <label>Replacement document date<input type="date" min="1000-01-01" max="9999-12-31" disabled={busy} value={replacement.date} onChange={(e) => setReplacement({ ...replacement, date: e.target.value })} /></label>
        <DocumentStatus label="Replacement status" value={replacement.status} disabled={busy} onChange={(e) => setReplacement({ ...replacement, status: e.target.value })} />

      </div>
      <label className={styles.replacementReason}>Replacement reason (optional)
        <textarea disabled={busy} rows={3} maxLength={1000} value={replacement.reason}
          placeholder="What changed and why? This will appear in version history."
          onChange={event => setReplacement({ ...replacement, reason: event.target.value })} />
      </label>
      <UploadDropzone disabled={busy} aria-label="Choose replacement file" data-dragging={dragging}
        onClick={() => replacementInput.current?.click()}
        onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={event => { event.preventDefault(); setDragging(false); chooseReplacement(event.dataTransfer.files); }}>
        {replacement.file ? <FileTypeIcon fileName={replacement.file.name} mimeType={replacement.file.type} /> : <FiUploadCloud size={24} className={styles.uploadIcon} />}
        <span>{busy ? "Uploading…" : replacement.file ? replacement.file.name : "Choose a file, or drag and drop it here"}</span>
        <span className={styles.uploadFormats}>{replacement.file ? "Choose or drop another file to change your selection." : "Select one replacement file."} Upload starts when you choose Save replacement.</span>
      </UploadDropzone>
      <input ref={replacementInput} className={styles.hiddenFileInput} type="file" aria-label="Replacement file" disabled={busy}
        onChange={event => { chooseReplacement(event.target.files); event.target.value = ""; }} />

    </StepEditor>}
  </RecordCard>;
}
