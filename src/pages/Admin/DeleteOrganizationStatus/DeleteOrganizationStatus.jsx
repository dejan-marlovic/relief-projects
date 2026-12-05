import AttentionNotice from "../../../components/AttentionNotice/AttentionNotice";
import GuidanceNote from "../../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../../components/ActionButton/ActionButton";
import useRefreshLoading from "../../../hooks/useRefreshLoading";
import useAutomaticRefresh from "../../../hooks/useAutomaticRefresh";
import SearchableSelect from "../../../components/SearchableSelect/SearchableSelect";
import useTransientMessage from "../../../hooks/useTransientMessage";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiTrash2, FiRefreshCw, FiLayers } from "react-icons/fi";

import styles from "./DeleteOrganizationStatus.module.scss";
import { BASE_URL } from "../../../config/api";

import { createAuthFetch, safeReadJson } from "../../../utils/http";
import ErrorBanner from "../../../components/ErrorBanner/ErrorBanner";

const DeleteOrganizationStatus = () => {
  const navigate = useNavigate();

  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);

  const [loading, setLoading, initialLoading] = useRefreshLoading(false);
  const [deleting, setDeleting] = useState(false);

  const [organizationStatuses, setOrganizationStatuses] = useState([]);
  const [selectedOrganizationStatusId, setSelectedOrganizationStatusId] =
    useState("");

  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useTransientMessage("");

  const selectedOrganizationStatus = useMemo(() => {
    const id = Number(selectedOrganizationStatusId);
    if (!id) return null;
    return (
      organizationStatuses.find(
        (organizationStatus) => organizationStatus.id === id,
      ) || null
    );
  }, [selectedOrganizationStatusId, organizationStatuses]);

  const loadOrganizationStatuses = async () => {
    try {
      setLoading(true);
      setFormError("");
      setSuccessMessage("");

      const res = await authFetch(
        `${BASE_URL}/api/organization-statuses/active`,
        {
          headers: { "Content-Type": "application/json" },
        },
      );

      if (!res.ok && res.status !== 204) {
        const data = await safeReadJson(res);
        setOrganizationStatuses([]);
        setFormError(
          data?.message ||
            data?.detail ||
            "Failed to load active organization statuses.",
        );
        return;
      }

      const data = await safeReadJson(res);
      const nextOrganizationStatuses = Array.isArray(data) ? data : [];

      setOrganizationStatuses(nextOrganizationStatuses);

      if (
        selectedOrganizationStatusId &&
        !nextOrganizationStatuses.some(
          (organizationStatus) =>
            organizationStatus.id === Number(selectedOrganizationStatusId),
        )
      ) {
        setSelectedOrganizationStatusId("");
      }
    } catch (err) {
      console.error("Error loading organization statuses:", err);
      setOrganizationStatuses([]);
      setFormError(
        err?.message || "Unexpected error while loading organization statuses.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrganizationStatuses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectChange = (e) => {
    setSelectedOrganizationStatusId(e.target.value);
    setFormError("");
    setSuccessMessage("");
  };

  const handleDelete = async () => {
    try {
      setFormError("");
      setSuccessMessage("");

      if (!selectedOrganizationStatus) {
        setFormError("Please select an organization status to delete.");
        return;
      }

      const confirmed = window.confirm(
        `Are you sure you want to delete organization status "${selectedOrganizationStatus.organizationStatusName}" (id: ${selectedOrganizationStatus.id})?`,
      );

      if (!confirmed) return;

      setDeleting(true);

      const res = await authFetch(
        `${BASE_URL}/api/organization-statuses/${selectedOrganizationStatus.id}`,
        {
          method: "DELETE",
        },
      );

      if (res.status === 404) {
        setFormError(
          "Organization status was not found. It may already have been deleted.",
        );
        await loadOrganizationStatuses();
        return;
      }

      if (!res.ok) {
        const data = await safeReadJson(res);
        setFormError(
          data?.message ||
            data?.detail ||
            "Failed to delete the organization status.",
        );
        return;
      }

      const deletedOrganizationStatusName =
        selectedOrganizationStatus.organizationStatusName;

      setOrganizationStatuses((prev) =>
        prev.filter(
          (organizationStatus) =>
            organizationStatus.id !== selectedOrganizationStatus.id,
        ),
      );
      setSelectedOrganizationStatusId("");
      setSuccessMessage(
        `Organization status "${deletedOrganizationStatusName}" was deleted successfully.`,
      );
    } catch (err) {
      console.error("Delete organization status error:", err);
      setFormError(
        err?.message || "Unexpected error while deleting organization status.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const inputClass = `${styles.textInput} ${formError && !selectedOrganizationStatusId ? styles.inputError : ""}`;

  useAutomaticRefresh(loadOrganizationStatuses, Boolean(loading) || Boolean(deleting) || Boolean(selectedOrganizationStatusId));
  return (
    <div className={styles.deleteContainer}>
      <div className={styles.formContainer}>
        <div className={styles.pageHeader}>
          <div className={styles.pageHeaderText}>
            <h3 className={styles.pageTitle}>Delete Organization Status</h3>
            <p className={styles.pageSubtitle}>
              Select an active organization status and soft delete it.
            </p>
          </div>
        </div>

        {formError && (
          <ErrorBanner message={formError} onDismiss={() => setFormError("")} />
        )}

        {successMessage && (
          <div className={styles.successBanner}>
            <FiLayers />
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
              <div data-mobile-tile="" className={styles.card}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitle}>
                    Choose organization status
                  </div>
                  <div className={styles.cardMeta}>Select the organization status to work with. Only active records are listed.</div>
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="deleteOrganizationStatusSelect">
                    Organization status
                  </label>
                  <SearchableSelect
                    id="deleteOrganizationStatusSelect"
                    className={inputClass}
                    value={selectedOrganizationStatusId}
                    onChange={handleSelectChange}
                    disabled={deleting}
                  >
                    <option value="">Select organization status</option>
                    {organizationStatuses.map((organizationStatus) => (
                      <option
                        key={organizationStatus.id}
                        value={organizationStatus.id}
                      >
                        {organizationStatus.organizationStatusName} (id:{" "}
                        {organizationStatus.id})
                      </option>
                    ))}
                  </SearchableSelect>
                </div>

                <GuidanceNote className={styles.mutedHint}>
                  Only active organization statuses are shown in the dropdown.
                </GuidanceNote>
              </div>

              <div data-mobile-tile="" className={styles.card}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitle}>
                    Selected organization status details
                  </div>
                  <div className={styles.cardMeta}>Review before deleting</div>
                </div>

                {selectedOrganizationStatus ? (
                  <div className={styles.detailList}>
                    <div className={styles.detailRow}>
                      <span className={styles.detailLabel}>Id</span>
                      <span className={styles.detailValue}>
                        {selectedOrganizationStatus.id}
                      </span>
                    </div>

                    <div className={styles.detailRow}>
                      <span className={styles.detailLabel}>
                        Organization status name
                      </span>
                      <span className={styles.detailValue}>
                        {selectedOrganizationStatus.organizationStatusName}
                      </span>
                    </div>

                    <AttentionNotice>
                      This calls the backend DELETE endpoint. In your current
                      backend setup, the organization status is soft deleted by
                      setting
                      <code> is_deleted = true </code>
                      and
                      <code> deleted_at = NOW()</code>.
                    </AttentionNotice>
                  </div>
                ) : (
                  <div className={styles.emptyState}>
                    Select an organization status to preview its details before
                    deleting.
                  </div>
                )}
              </div>
            </div>

            <div data-action-group="section" className={styles.bottomActions}>
              {formError && <ActionButton
                type="button"
                onClick={loadOrganizationStatuses}
                className={styles.secondaryButton}
                disabled={loading || deleting}
              >
                <FiRefreshCw /> Retry loading
              </ActionButton>}

              <ActionButton
                type="button"
                onClick={handleDelete}
                className={styles.deleteButton}
                disabled={deleting || !selectedOrganizationStatus}
              >
                <FiTrash2 />{" "}
                {deleting ? "Deleting..." : "Delete organization status"}
              </ActionButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default DeleteOrganizationStatus;
