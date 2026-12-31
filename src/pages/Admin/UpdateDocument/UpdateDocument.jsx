import DocumentVersionSelect from "../../../components/DocumentVersionSelect/DocumentVersionSelect";
import { ErrorState } from "../../../components/ReadState/ReadState";
import ActionButton from "../../../components/ActionButton/ActionButton";
import useRefreshLoading from "../../../hooks/useRefreshLoading";
import useAutomaticRefresh from "../../../hooks/useAutomaticRefresh";
import SearchableSelect from "../../../components/SearchableSelect/SearchableSelect";
import useTransientMessage from "../../../hooks/useTransientMessage";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiSave, FiRefreshCw, FiEdit3 } from "react-icons/fi";

import styles from "../UpdateUser/UpdateUser.module.scss";
import { BASE_URL } from "../../../config/api";
import {
  createAuthFetch,
  safeReadJson,
  extractFieldErrors,
} from "../../../utils/http";
import ErrorBanner from "../../../components/ErrorBanner/ErrorBanner";
import useDocumentCategories from "../../../hooks/useDocumentCategories";
import DocumentStatus from "../../../components/DocumentStatus/DocumentStatus";
import { documentMetadataChanges, uploaderLabel, uploadTimeLabel } from "../../../utils/documentMetadata";

const initialForm = {
  selectedId: "",
  employeeId: "",
  projectId: "",
  documentName: "",
  documentPath: "",
  category: "UNCATEGORIZED",
  documentDate: "",
  status: "",
};

const validate = (values) => {
  const errors = {};

  if (!values.selectedId) errors.selectedId = "Please select a document.";
  if (!values.employeeId) errors.employeeId = "Employee is required.";
  if (!values.projectId) errors.projectId = "Project is required.";
  if (!values.documentName?.trim())
    errors.documentName = "Document name is required.";

  return errors;
};

const UpdateDocument = () => {
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  const { categories, categoryError, retryCategories } = useDocumentCategories(authFetch);

  const [documents, setDocuments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState(initialForm);

  const [loading, setLoading, initialLoading] = useRefreshLoading(false);
  const [saving, setSaving] = useState(false);

  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useTransientMessage("");
  const [fieldErrors, setFieldErrors] = useState({});

  const selectedDocument = useMemo(() => {
    const id = Number(form.selectedId);
    if (!id) return null;
    return documents.find((item) => item.id === id) || null;
  }, [form.selectedId, documents]);
  const historical = selectedDocument?.isCurrent === false;
  const linked = Boolean(selectedDocument?.predecessorDocumentId || selectedDocument?.successorDocumentId);

  const employeeLabelById = useMemo(() => {
    return employees.reduce((acc, item) => {
      acc[item.id] =
        `${item.firstName || ""} ${item.lastName || ""}`.trim() ||
        `Employee #${item.id} · Name unavailable`;
      return acc;
    }, {});
  }, [employees]);

  const projectLabelById = useMemo(() => {
    return projects.reduce((acc, item) => {
      acc[item.id] = item.projectName || item.name || `Project #${item.id} · Name unavailable`;
      return acc;
    }, {});
  }, [projects]);

  const inputClass = (name) =>
    `${styles.textInput} ${fieldErrors?.[name] ? styles.inputError : ""}`;

  const loadData = async () => {
    try {
      setLoading(true);
      setFormError("");
      setSuccessMessage("");

      const [documentRes, employeeRes, projectRes] = await Promise.all([
        authFetch(`${BASE_URL}/api/documents/active`, {
          headers: { "Content-Type": "application/json" },
        }),
        authFetch(`${BASE_URL}/api/employees/active`, {
          headers: { "Content-Type": "application/json" },
        }),
        authFetch(`${BASE_URL}/api/projects/active`, {
          headers: { "Content-Type": "application/json" },
        }),
      ]);

      const documentData = await safeReadJson(documentRes);
      const employeeData = await safeReadJson(employeeRes);
      const projectData = await safeReadJson(projectRes);
      if (!documentRes.ok || !employeeRes.ok || !projectRes.ok) throw new Error("Could not refresh document metadata.");

      setDocuments(Array.isArray(documentData) ? documentData : []);
      setEmployees(Array.isArray(employeeData) ? employeeData : []);
      setProjects(Array.isArray(projectData) ? projectData : []);
      setForm(initialForm);
    } catch (err) {
      console.error("Load documents error:", err);
      setDocuments([]);
      setEmployees([]);
      setProjects([]);
      setFormError(
        err?.message || "Unexpected error while loading document data.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectChange = (e) => {
    const selectedId = e.target.value;

    setFieldErrors({});
    setFormError("");
    setSuccessMessage("");

    if (!selectedId) {
      setForm(initialForm);
      return;
    }

    const selected = documents.find((item) => item.id === Number(selectedId));

    setForm({
      selectedId,
      employeeId: selected?.employeeId ? String(selected.employeeId) : "",
      projectId: selected?.projectId ? String(selected.projectId) : "",
      documentName: selected?.documentName || "",
      documentPath: selected?.documentPath || "",
      category: selected?.category || "UNCATEGORIZED",
      documentDate: selected?.documentDate || "",
      status: selected?.status || "",
    });
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));

    setFieldErrors((prev) => ({
      ...prev,
      [name]: "",
    }));

    setFormError("");
    setSuccessMessage("");
  };

  const resetForm = () => {
    if (!selectedDocument) {
      setForm(initialForm);
      return;
    }

    setForm({
      selectedId: String(selectedDocument.id),
      employeeId: selectedDocument.employeeId
        ? String(selectedDocument.employeeId)
        : "",
      projectId: selectedDocument.projectId
        ? String(selectedDocument.projectId)
        : "",
      documentName: selectedDocument.documentName || "",
      documentPath: selectedDocument.documentPath || "",
      category: selectedDocument.category || "UNCATEGORIZED",
      documentDate: selectedDocument.documentDate || "",
      status: selectedDocument.status || "",
    });

    setFieldErrors({});
    setFormError("");
    setSuccessMessage("");
  };

  const handleUpdate = async () => {
    if (historical) return;
    try {
      setFormError("");
      setSuccessMessage("");
      setFieldErrors({});

      const errors = validate(form);
      if (Object.keys(errors).length) {
        setFieldErrors(errors);
        setFormError("Please fix the highlighted fields.");
        return;
      }

      setSaving(true);

      const payload = {
        employeeId: Number(form.employeeId),
        projectId: Number(form.projectId),
        documentName: form.documentName.trim(),
        ...documentMetadataChanges(form, selectedDocument),
      };

      const res = await authFetch(
        `${BASE_URL}/api/documents/${Number(form.selectedId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      const data = await safeReadJson(res);

      if (!res.ok) {
        if (res.status === 409) {
          await loadData();
          setFormError(data?.message || "The document changed. Select it again after refreshing.");
          return;
        }
        const fe = extractFieldErrors(data);
        if (fe) setFieldErrors(fe);

        setFormError(
          data?.message ||
            data?.detail ||
            "There was a problem updating the document.",
        );
        return;
      }

      setDocuments((prev) =>
        prev.map((item) =>
          item.id === Number(form.selectedId)
            ? { ...item, ...payload, ...data, id: item.id }
            : item,
        ),
      );

      setSuccessMessage(
        `Document "${data?.documentName || payload.documentName}" updated successfully.`,
      );
    } catch (err) {
      console.error("Update document error:", err);
      setFormError(err?.message || "Unexpected error while updating document.");
    } finally {
      setSaving(false);
    }
  };

  useAutomaticRefresh(loadData, Boolean(loading) || Boolean(saving) || Boolean(form.selectedId));
  return (
    <div className={styles.updateContainer}>
      <div className={styles.formContainer}>
        <div className={styles.pageHeader}>
          <div className={styles.pageHeaderText}>
            <h3 className={styles.pageTitle}>Update Document</h3>
            <p className={styles.pageSubtitle}>
              Select an active document and update its metadata.
            </p>
          </div>
        </div>

        {formError && (
          <ErrorBanner message={formError} onDismiss={() => setFormError("")} />
        )}
        {categoryError && <ErrorState as="div" >{categoryError} <ActionButton type="button" onClick={retryCategories}>Retry categories</ActionButton></ErrorState>}

        {successMessage && (
          <div className={styles.successBanner}>
            <FiEdit3 />
            <span>{successMessage}</span>
          </div>
        )}

        {initialLoading ? (
          <div className={styles.skeletonWrap}>
            <div className={styles.skeletonLine} />
            <div className={styles.skeletonLine} />
            <div className={styles.skeletonLineShort} />
          </div>
        ) : (
          <>
            <div className={styles.grid}>
              <div data-mobile-tile="Choose document" className={styles.card}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitle}>Choose document</div>
                  <div className={styles.cardMeta}>Select the document to work with. Active documents only.</div>
                </div>

                <div className={styles.formGroup}>
                  <label>Document</label>
                  <DocumentVersionSelect getContext={document => projectLabelById[document.projectId] || `Project #${document.projectId} · Name unavailable`} documents={documents}
                    className={inputClass("selectedId")}
                    value={form.selectedId}
                    onChange={handleSelectChange}
                    disabled={saving}
                  >
                    <option value="">Select document</option>

                  </DocumentVersionSelect>
                </div>
              </div>

              <div data-mobile-tile="Edit details" className={styles.card}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitle}>Edit details</div>
                  <div className={styles.cardMeta}>Update the selected record’s details. Document metadata only.</div>
                </div>
                {historical && <p>Historical version · metadata is read-only.</p>}
                {linked && <p>Linked versions stay in the same project.</p>}
                <div className={styles.formGroup}>
                  <DocumentStatus className={inputClass("status")} value={form.status} allowUnknown={!selectedDocument?.status} disabled={!form.selectedId || saving || historical} onChange={(e) => setForm((previous) => ({ ...previous, status: e.target.value }))} />
                  <small>Final is a descriptive label, not approval or proof of signing.</small>
                  {fieldErrors.status && <ErrorState as="span" >{fieldErrors.status}</ErrorState>}
                </div>

                <div className={styles.formGroup}>
                  <label>Employee attribution</label>
                  <SearchableSelect
                    className={inputClass("employeeId")}
                    name="employeeId"
                    value={form.employeeId}
                    onChange={handleInputChange}
                    disabled={!form.selectedId || saving || historical}
                  >
                    <option value="">Select employee</option>
                    {employees.map((item) => (
                      <option key={item.id} value={item.id}>
                        {employeeLabelById[item.id]} (id: {item.id})
                      </option>
                    ))}
                  </SearchableSelect>
                </div>

                <div className={styles.formGroup}>
                  <label>Project</label>
                  <SearchableSelect
                    className={inputClass("projectId")}
                    name="projectId"
                    value={form.projectId}
                    onChange={handleInputChange}
                    disabled={!form.selectedId || saving || historical || linked}
                  >
                    <option value="">Select project</option>
                    {projects.map((item) => (
                      <option key={item.id} value={item.id}>
                        {projectLabelById[item.id]} (id: {item.id})
                      </option>
                    ))}
                  </SearchableSelect>
                </div>

                <div className={styles.formGroup}>
                  <label>Document name</label>
                  <input
                    className={inputClass("documentName")}
                    name="documentName"
                    value={form.documentName}
                    onChange={handleInputChange}
                    disabled={!form.selectedId || saving || historical}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="document-category">Category</label>
                  <SearchableSelect id="document-category" name="category" className={inputClass("category")} value={form.category} onChange={handleInputChange} disabled={!form.selectedId || saving || historical || !categories.length}>
                    {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
                  </SearchableSelect>
                  {fieldErrors.category && <ErrorState as="span" >{fieldErrors.category}</ErrorState>}
                </div>
                <div className={styles.formGroup}>
                  <label htmlFor="document-date">Document date (optional)</label>
                  <input id="document-date" name="documentDate" className={inputClass("documentDate")} type="date" min="1000-01-01" max="9999-12-31" value={form.documentDate} onChange={handleInputChange} disabled={!form.selectedId || saving || historical} />
                  <small>Leave empty to clear the document date.</small>
                  {!form.documentDate && selectedDocument?.documentDateUnknownReason && <small>Unknown date · {selectedDocument.documentDateUnknownReason}</small>}
                  {fieldErrors.documentDate && <ErrorState as="span" >{fieldErrors.documentDate}</ErrorState>}
                </div>
                {selectedDocument && <div className={styles.formGroup}>
                  <span>Uploaded by {uploaderLabel(selectedDocument)}</span>
                  <span>Uploaded: {uploadTimeLabel(selectedDocument.uploadedAt)}</span>
                  <small>Recorded at upload; independent of employee attribution.</small>
                </div>}
                <div className={styles.formGroup}>
                  <label htmlFor="document-storage-key">Stored file (read-only)</label>
                  <input
                    id="document-storage-key"
                    className={inputClass("documentPath")}
                    name="documentPath"
                    value={form.documentPath}
                    readOnly
                    disabled={!form.selectedId || saving || historical}
                  />
                </div>
              </div>
            </div>

            <div data-action-group="section" className={styles.bottomActions}>
              {formError && <ActionButton
                type="button"
                onClick={loadData}
                className={styles.secondaryButton}
                disabled={loading || saving}
              >
                <FiRefreshCw /> Retry loading
              </ActionButton>}

              <ActionButton
                type="button"
                onClick={resetForm}
                className={styles.secondaryButton}
                disabled={saving}
              >
                <FiRefreshCw /> Reset form
              </ActionButton>

              <ActionButton
                type="button"
                onClick={handleUpdate}
                className={styles.saveButton}
                disabled={saving || historical || !form.selectedId}
              >
                <FiSave /> {saving ? "Saving..." : "Update document"}
              </ActionButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default UpdateDocument;
