import DocumentLabel from "../../../components/DocumentLabel/DocumentLabel";
import { ErrorState } from "../../../components/ReadState/ReadState";
import GuidanceNote from "../../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../../components/ActionButton/ActionButton";
import SearchableSelect from "../../../components/SearchableSelect/SearchableSelect";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiSave, FiX } from "react-icons/fi";

import styles from "../CreateUser/CreateUser.module.scss";
import { BASE_URL } from "../../../config/api";
import { createAuthFetch, safeReadJson } from "../../../utils/http";
import ErrorBanner from "../../../components/ErrorBanner/ErrorBanner";
import useDocumentCategories from "../../../hooks/useDocumentCategories";
import DocumentStatus from "../../../components/DocumentStatus/DocumentStatus";

const initialForm = {
  projectId: "",
  file: null,
  category: "UNCATEGORIZED",
  documentDate: "",
  status: "DRAFT",
};

const validate = (values) => {
  const errors = {};
  if (!values.projectId) errors.projectId = "Project is required.";
  if (!values.file) errors.file = "Document file is required.";
  return errors;
};

const CreateDocument = () => {
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  const { categories, categoryError, retryCategories } = useDocumentCategories(authFetch);

  const [loading, setLoading] = useState(false);
  const [loadingLists, setLoadingLists] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [form, setForm] = useState(initialForm);

  const [projects, setProjects] = useState([]);

  const inputClass = (name) =>
    `${styles.textInput} ${fieldErrors?.[name] ? styles.inputError : ""}`;

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoadingLists(true);

        const projectRes = await authFetch(`${BASE_URL}/api/projects/active`);
        const projectData = await safeReadJson(projectRes);
        if (!projectRes.ok) throw new Error("Could not load projects.");
        setProjects(Array.isArray(projectData) ? projectData : []);
      } catch (err) {
        console.error("Error loading document form data:", err);
        setFormError("Failed to load related data.");
      } finally {
        setLoadingLists(false);
      }
    };

    loadData();
  }, [authFetch]);

  const handleChange = (e) => {
    const { name, value, files } = e.target;

    if (name === "file") {
      setForm((prev) => ({ ...prev, file: files?.[0] || null }));
    } else {
      setForm((prev) => ({ ...prev, [name]: value }));
    }

    setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    setFormError("");
  };

  const resetForm = () => {
    setForm(initialForm);
    setFieldErrors({});
    setFormError("");
  };

  const handleCreate = async () => {
    try {
      setFormError("");
      setFieldErrors({});

      const errors = validate(form);
      if (Object.keys(errors).length) {
        setFieldErrors(errors);
        setFormError("Please fix the highlighted fields.");
        return;
      }

      setLoading(true);

      const formData = new FormData();
      formData.append("file", form.file);
      formData.append("projectId", String(Number(form.projectId)));
      formData.append("category", form.category);
      formData.append("status", form.status);
      if (form.documentDate) formData.append("documentDate", form.documentDate);

      const res = await authFetch(`${BASE_URL}/api/documents/upload`, {
        method: "POST",
        body: formData,
      });

      const data = await safeReadJson(res);

      if (!res.ok) {
        setFieldErrors(data?.fieldErrors || {});
        setFormError(
          data?.message ||
            data?.detail ||
            "There was a problem uploading the document.",
        );
        return;
      }

      // Successful mutations are announced by the shared notification banner.
      resetForm();
    } catch (err) {
      console.error("Create document error:", err);
      setFormError(
        err?.message || "Unexpected error while uploading document.",
      );
    } finally {
      setLoading(false);
    }
  };

  if (loadingLists) {
    return (
      <div className={styles.createContainer}>
        <div className={styles.formContainer}>
          <div className={styles.skeletonWrap}>
            <div className={styles.skeletonLine} />
            <div className={styles.skeletonLine} />
            <div className={styles.skeletonLineShort} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.createContainer}>
      <div className={styles.formContainer}>
        <div className={styles.pageHeader}>
          <div className={styles.pageHeaderText}>
            <h3 className={styles.pageTitle}>Create Document</h3>
            <p className={styles.pageSubtitle}>
              Upload a document for a project. Upload attribution is recorded from your signed-in account.
            </p>
          </div>
        </div>

        {formError && (
          <ErrorBanner message={formError} onDismiss={() => setFormError("")} />
        )}
        {categoryError && <ErrorState as="div" >{categoryError} <ActionButton type="button" onClick={retryCategories}>Retry categories</ActionButton></ErrorState>}

        <div className={styles.grid}>
          <div data-mobile-tile="Relations" className={styles.card}>
            <div className={styles.cardHeader}>
              <div className={styles.cardTitle}>Relations</div>
              <div className={styles.cardMeta}>Required links</div>
            </div>

            <div className={styles.formGroup}>
              <label>Project</label>
              <SearchableSelect
                className={inputClass("projectId")}
                name="projectId"
                value={form.projectId}
                onChange={handleChange}
              >
                <option value="">Select project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectName} (id: {p.id})
                  </option>
                ))}
              </SearchableSelect>
            </div>
          </div>

          <div data-mobile-tile="Document upload" className={styles.card}>
            <div className={styles.cardHeader}>
              <div className={styles.cardTitle}>Document upload</div>
              <div className={styles.cardMeta}>Required file</div>
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="new-document-category">Category</label>
              <SearchableSelect id="new-document-category" name="category" className={inputClass("category")} value={form.category} onChange={handleChange} disabled={loading || !categories.length}>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
              </SearchableSelect>
              {fieldErrors.category && <ErrorState as="span" >{fieldErrors.category}</ErrorState>}
            </div>
            <div className={styles.formGroup}>
              <DocumentStatus className={inputClass("status")} value={form.status} disabled={loading} onChange={(e) => setForm((previous) => ({ ...previous, status: e.target.value }))} />
              <small>Final is a descriptive label, not approval or proof of signing.</small>
              {fieldErrors.status && <ErrorState as="span" >{fieldErrors.status}</ErrorState>}
            </div>
            <div className={styles.formGroup}>
              <label htmlFor="new-document-date">Document date (optional)</label>
              <input id="new-document-date" name="documentDate" type="date" min="1000-01-01" max="9999-12-31" className={inputClass("documentDate")} value={form.documentDate} onChange={handleChange} disabled={loading} />
              {fieldErrors.documentDate && <ErrorState as="span" >{fieldErrors.documentDate}</ErrorState>}
            </div>
            <div className={styles.formGroup}>
              <label>File</label>
              <input
                className={inputClass("file")}
                type="file"
                name="file"
                onChange={handleChange}
              />
              {form.file && (
                <GuidanceNote className={styles.mutedHint}>
                  <DocumentLabel fileName={form.file.name} mimeType={form.file.type}>Selected: {form.file.name}</DocumentLabel>
                </GuidanceNote>
              )}
            </div>
          </div>
        </div>

        <div data-action-group="section" className={styles.bottomActions}>
          <ActionButton
            type="button"
            onClick={handleCreate}
            className={styles.saveButton}
            disabled={loading || !categories.length}
          >
            <FiSave /> Upload document
          </ActionButton>

          <ActionButton
            type="button"
            onClick={resetForm}
            className={styles.deleteButton}
            disabled={loading}
          >
            <FiX /> Reset form
          </ActionButton>
        </div>
      </div>
    </div>
  );
};

export default CreateDocument;
