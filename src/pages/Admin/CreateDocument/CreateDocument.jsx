import DocumentUploadFields, { emptyMetadata, missingMetadata, appendMetadata } from "../../../components/DocumentUploadFields/DocumentUploadFields";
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


const initialForm = {
  projectId: "",
  file: null,
  ...emptyMetadata(),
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
    if (loading || missingMetadata(form, categories).length) return;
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
      appendMetadata(formData, form);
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
              <label htmlFor="upload-project">Project *</label>
              <SearchableSelect
                className={inputClass("projectId")}
                id="upload-project" name="projectId"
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

            <DocumentUploadFields value={form} onChange={setForm} categories={categories} disabled={loading} />
            {["status", "category", "documentDate", "documentDateUnknownReason"].map(key =>
              fieldErrors[key] && <ErrorState key={key}>{fieldErrors[key]}</ErrorState>)}
            <div className={styles.formGroup}>
              <label htmlFor="upload-file">File *</label>
              <input
                className={inputClass("file")}
                type="file"
                id="upload-file" name="file"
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
            disabled={loading || !form.file || !form.projectId || !!missingMetadata(form, categories).length}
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
