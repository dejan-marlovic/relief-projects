import AttentionNotice from "../../../components/AttentionNotice/AttentionNotice";
import GuidanceNote from "../../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../../components/ActionButton/ActionButton";
import useRefreshLoading from "../../../hooks/useRefreshLoading";
import useAutomaticRefresh from "../../../hooks/useAutomaticRefresh";
import SearchableSelect from "../../../components/SearchableSelect/SearchableSelect";
import useTransientMessage from "../../../hooks/useTransientMessage";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiTrash2, FiRefreshCw, FiRepeat } from "react-icons/fi";

import styles from "./DeleteTransactionStatus.module.scss";
import { BASE_URL } from "../../../config/api";

import { createAuthFetch, safeReadJson } from "../../../utils/http";
import ErrorBanner from "../../../components/ErrorBanner/ErrorBanner";

const DeleteTransactionStatus = () => {
  const navigate = useNavigate();

  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);

  const [loading, setLoading, initialLoading] = useRefreshLoading(false);
  const [deleting, setDeleting] = useState(false);

  const [transactionStatuses, setTransactionStatuses] = useState([]);
  const [selectedTransactionStatusId, setSelectedTransactionStatusId] =
    useState("");

  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useTransientMessage("");

  const selectedTransactionStatus = useMemo(() => {
    const id = Number(selectedTransactionStatusId);
    if (!id) return null;
    return transactionStatuses.find((status) => status.id === id) || null;
  }, [selectedTransactionStatusId, transactionStatuses]);

  const loadTransactionStatuses = async () => {
    try {
      setLoading(true);
      setFormError("");
      setSuccessMessage("");

      const res = await authFetch(
        `${BASE_URL}/api/transaction-statuses/active`,
        {
          headers: { "Content-Type": "application/json" },
        },
      );

      if (!res.ok && res.status !== 204) {
        const data = await safeReadJson(res);
        setTransactionStatuses([]);
        setFormError(
          data?.message ||
            data?.detail ||
            "Failed to load active transaction statuses.",
        );
        return;
      }

      const data = await safeReadJson(res);
      const nextTransactionStatuses = Array.isArray(data) ? data : [];

      setTransactionStatuses(nextTransactionStatuses);

      if (
        selectedTransactionStatusId &&
        !nextTransactionStatuses.some(
          (status) => status.id === Number(selectedTransactionStatusId),
        )
      ) {
        setSelectedTransactionStatusId("");
      }
    } catch (err) {
      console.error("Error loading transaction statuses:", err);
      setTransactionStatuses([]);
      setFormError(
        err?.message || "Unexpected error while loading transaction statuses.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactionStatuses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectChange = (e) => {
    setSelectedTransactionStatusId(e.target.value);
    setFormError("");
    setSuccessMessage("");
  };

  const handleDelete = async () => {
    try {
      setFormError("");
      setSuccessMessage("");

      if (!selectedTransactionStatus) {
        setFormError("Please select a transaction status to delete.");
        return;
      }

      const confirmed = window.confirm(
        `Are you sure you want to delete transaction status "${selectedTransactionStatus.transactionStatusName}" (id: ${selectedTransactionStatus.id})?`,
      );

      if (!confirmed) return;

      setDeleting(true);

      const res = await authFetch(
        `${BASE_URL}/api/transaction-statuses/${selectedTransactionStatus.id}`,
        {
          method: "DELETE",
        },
      );

      if (res.status === 404) {
        setFormError(
          "Transaction status was not found. It may already have been deleted.",
        );
        await loadTransactionStatuses();
        return;
      }

      if (!res.ok) {
        const data = await safeReadJson(res);
        setFormError(
          data?.message ||
            data?.detail ||
            "Failed to delete the transaction status.",
        );
        return;
      }

      const deletedStatusName = selectedTransactionStatus.transactionStatusName;

      setTransactionStatuses((prev) =>
        prev.filter((status) => status.id !== selectedTransactionStatus.id),
      );
      setSelectedTransactionStatusId("");
      setSuccessMessage(
        `Transaction status "${deletedStatusName}" was deleted successfully.`,
      );
    } catch (err) {
      console.error("Delete transaction status error:", err);
      setFormError(
        err?.message || "Unexpected error while deleting transaction status.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const inputClass = `${styles.textInput} ${
    formError && !selectedTransactionStatusId ? styles.inputError : ""
  }`;

  useAutomaticRefresh(loadTransactionStatuses, Boolean(loading) || Boolean(deleting) || Boolean(selectedTransactionStatusId));
  return (
    <div className={styles.deleteContainer}>
      <div className={styles.formContainer}>
        <div className={styles.pageHeader}>
          <div className={styles.pageHeaderText}>
            <h3 className={styles.pageTitle}>Delete Transaction Status</h3>
            <p className={styles.pageSubtitle}>
              Select an active transaction status and soft delete it.
            </p>
          </div>
        </div>

        {formError && (
          <ErrorBanner message={formError} onDismiss={() => setFormError("")} />
        )}

        {successMessage && (
          <div className={styles.successBanner}>
            <FiRepeat />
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
                    Choose transaction status
                  </div>
                  <div className={styles.cardMeta}>Select the transaction status to work with. Only active records are listed.</div>
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="deleteTransactionStatusSelect">
                    Transaction status
                  </label>
                  <SearchableSelect
                    id="deleteTransactionStatusSelect"
                    className={inputClass}
                    value={selectedTransactionStatusId}
                    onChange={handleSelectChange}
                    disabled={deleting}
                  >
                    <option value="">Select transaction status</option>
                    {transactionStatuses.map((status) => (
                      <option key={status.id} value={status.id}>
                        {status.transactionStatusName} (id: {status.id})
                      </option>
                    ))}
                  </SearchableSelect>
                </div>

                <GuidanceNote className={styles.mutedHint}>
                  Only active transaction statuses are shown in the dropdown.
                </GuidanceNote>
              </div>

              <div data-mobile-tile="" className={styles.card}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitle}>
                    Selected transaction status details
                  </div>
                  <div className={styles.cardMeta}>Review before deleting</div>
                </div>

                {selectedTransactionStatus ? (
                  <div className={styles.detailList}>
                    <div className={styles.detailRow}>
                      <span className={styles.detailLabel}>Id</span>
                      <span className={styles.detailValue}>
                        {selectedTransactionStatus.id}
                      </span>
                    </div>

                    <div className={styles.detailRow}>
                      <span className={styles.detailLabel}>
                        Transaction status name
                      </span>
                      <span className={styles.detailValue}>
                        {selectedTransactionStatus.transactionStatusName}
                      </span>
                    </div>

                    <AttentionNotice>
                      This calls the backend DELETE endpoint. In your current
                      backend setup, the transaction status is soft deleted by
                      setting
                      <code> is_deleted = true </code>
                      and
                      <code> deleted_at = NOW()</code>.
                    </AttentionNotice>
                  </div>
                ) : (
                  <div className={styles.emptyState}>
                    Select a transaction status to preview its details before
                    deleting.
                  </div>
                )}
              </div>
            </div>

            <div data-action-group="section" className={styles.bottomActions}>
              {formError && <ActionButton
                type="button"
                onClick={loadTransactionStatuses}
                className={styles.secondaryButton}
                disabled={loading || deleting}
              >
                <FiRefreshCw /> Retry loading
              </ActionButton>}

              <ActionButton
                type="button"
                onClick={handleDelete}
                className={styles.deleteButton}
                disabled={deleting || !selectedTransactionStatus}
              >
                <FiTrash2 />{" "}
                {deleting ? "Deleting..." : "Delete transaction status"}
              </ActionButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default DeleteTransactionStatus;
