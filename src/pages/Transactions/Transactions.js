import { useReviewTarget } from "../../components/ProjectCloseout/CloseoutNavigation";
import { addFinanceSheets, amountFormat, inBatches, loadFinance } from "./transactionExport";
import { EmptyState } from "../../components/ReadState/ReadState";
import GuidanceNote from "../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../components/ActionButton/ActionButton";
import { namedReference } from "../../utils/recordLabels";
import MobileRecordDeck from "../../components/MobileRecordDeck/MobileRecordDeck";
import useArchivedProject from "../../hooks/useArchivedProject";
import ApprovalDialog from "../../components/ApprovalDialog/ApprovalDialog";
import ColumnResize, { useColumnWidths } from "../../components/ColumnResize/ColumnResize";
import useFinancialRefresh from "../../hooks/useFinancialRefresh";
import { financialBudgetEligible } from "../../utils/budgetRevisions";
import { appFetch as fetch } from "../../utils/appFetch";
import { decimalUnits, fundingErrors, fundingCurrencyLabel, matchesDecimalRange, sumAmounts, remainingFunding, fundingExcel } from "../../utils/transactionFunding";
import { budgetOptionLabel } from "../../utils/budgetDisplay";
import useMediaQuery from "../../hooks/useMediaQuery";
import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import ExcelJS from "exceljs";
import { ProjectContext } from "../../context/ProjectContext";
import { useAuth } from "../../context/AuthContext";
import Transaction from "./Transaction/Transaction";
import styles from "./Transactions.module.scss";
import {
  FiPlus,
  FiColumns,
  FiTrash2,
  FiDownload,
  FiChevronUp,
  FiChevronDown,
} from "react-icons/fi";

import { BASE_URL } from "../../config/api"; // adjust path if needed
import { sortRows } from "../../utils/tableSorting";
import ColumnFilter from "../../components/ColumnFilter/ColumnFilter";
import ClearFiltersButton from "../../components/ClearFiltersButton/ClearFiltersButton";
import { getSelectedProjectName } from "../../utils/projectDisplay";
import { matchesDateRange, matchesNumberRange, matchesSelect, matchesText } from "../../utils/tableSorting";
import { formatApiError, readApiError } from "../../utils/apiErrors";
import ReturnReasonDialog from "../../components/ReturnReasonDialog/ReturnReasonDialog";
import ErrorBanner from "../../components/ErrorBanner/ErrorBanner";
import { useUnsavedChange } from "../../context/UnsavedChangesContext";

const budgetProjectId = (budget) =>
  budget?.projectId ?? budget?.project?.id ?? null;

export const approvedBudgetOptions = (
  budgets = [],
  currentBudgetId = null,
  projectId = null,
) =>
  budgets.filter(
    (budget) =>
      (projectId == null ||
        String(budgetProjectId(budget)) === String(projectId)) &&
      ((financialBudgetEligible(budget) && budget.lifecycleStatus === "APPROVED") ||
        (currentBudgetId != null &&
          String(budget.id) === String(currentBudgetId))),
  );

export const transactionLifecycleStatus = (transaction) =>
  transaction?.lifecycleStatus || "DRAFT";

export const canSubmitTransactionLifecycle = (transaction, canSubmit) =>
  Boolean(canSubmit) &&
  ["DRAFT", "RETURNED"].includes(transactionLifecycleStatus(transaction));

export const costDetailsForBudget = (costDetails = [], budgetId = null) => {
  if (budgetId == null || budgetId === "") return [];
  return costDetails.filter(
    (costDetail) => String(costDetail.budgetId) === String(budgetId),
  );
};

export const isTransactionLifecycleEditable = (transaction) =>
  ["DRAFT", "RETURNED"].includes(transactionLifecycleStatus(transaction));

const blankTx = {
  organizationId: "",
  projectId: "",
  budgetId: "",
  financierOrganizationId: "",
  transactionStatusId: "",
  appliedForAmount: "",
  approvedAmount: "",
  ownContribution: "",
  datePlanned: "",
  okStatus: "",
};

const headerLabels = [
  "Actions",
  "Tx ID", // ✅ NEW (read-only)
  "Org",
  "Project",
  "Budget",
  "Financier",
  "Status",
  "Requested funding",
  "Approved funding",
  "Own Contrib",
  "Date Planned",
  "OK Status",
];

const HEADER_SORT_KEYS = [
  null,
  "id",
  "organization",
  "project",
  "budget",
  "financier",
  "status",
  "appliedForAmount",
  "approvedAmount",
  "ownContribution",
  "datePlanned",
  "okStatus",
];

// Added one width for Tx ID
const BASE_COL_WIDTHS = [
  190, // Actions
  110, // ✅ Tx ID
  160, // Org
  220, // Project
  260, // Budget
  180, // Financier
  160, // Status
  180, // Requested funding (including sort/filter controls)
  180, // Approved funding (including sort/filter controls)
  110, // Own Contrib
  170, // Date Planned
  100, // OK Status
];

const toSortableDate = (value) => {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
};

const Transactions = ({ refreshTrigger }) => {
  const closeoutTarget = useReviewTarget();
  const { selectedProjectId, projects } = useContext(ProjectContext);
  const { hasRole, hasAnyRole } = useAuth();
  const archivedProject = useArchivedProject();
  const canEditTransactions = !archivedProject && hasAnyRole("ADMIN", "FINANCE");
  const canDeleteTransactions = !archivedProject && hasRole("ADMIN");
  const canManageAllocations = !archivedProject && hasAnyRole("ADMIN", "FINANCE");
  const canReviewTransactions = !archivedProject && hasAnyRole("ADMIN", "APPROVER");

  const [transactions, setTransactions] = useState([]);
  const [selectedTxIds, setSelectedTxIds] = useState(() => new Set());
  const compact = useMediaQuery("(max-width: 1100px)");
  const FilterContainer = compact ? "details" : React.Fragment;
  const [saving, setSaving] = useState(false);
  const saveInProgress = useRef(false);
  const [editingId, setEditingId] = useState(null);
  const [editedValues, setEditedValues] = useState({});
  useUnsavedChange("transactions-editor", editingId !== null);
  const [expandedTxId, setExpandedTxId] = useState(null);
  const [submittingTxId, setSubmittingTxId] = useState(null);
  const [reviewingTxId, setReviewingTxId] = useState(null);
  const [historyRefreshKeys, setHistoryRefreshKeys] = useState({});
  const [returnTarget, setReturnTarget] = useState(null);
  const [exportingSelected, setExportingSelected] = useState(false);
  const [sortConfig, setSortConfig] = useState(null);
  const emptyFilters = () => ({ id:{min:"",max:""}, organization:"", project:"", budget:"", financier:"", status:"", appliedForAmount:{min:"",max:""}, approvedAmount:{min:"",max:""}, ownContribution:"", datePlanned:{from:"",to:""}, okStatus:"" });
  const [filters, setFilters] = useState(emptyFilters);
  const hasActiveFilters = JSON.stringify(filters) !== JSON.stringify(emptyFilters());

  // dropdown data
  const [orgOptions, setOrgOptions] = useState([]);
  const [projectOptions, setProjectOptions] = useState([]);
  const [statusOptions, setStatusOptions] = useState([]);
  const [budgetOptions, setBudgetOptions] = useState([]);
  const [costDetailOptions, setCostDetailOptions] = useState([]);

  // UI
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState(() =>
    Array(headerLabels.length).fill(true),
  );

  // errors
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  // refs
  const tableRef = useRef(null);
  const newRowRef = useRef(null);

  const toggleCol = (i) => {
    if (i === 0) return; // keep Actions visible
    setVisibleCols((prev) => {
      const next = [...prev];
      next[i] = !next[i];
      return next;
    });
  };

  const token = useMemo(() => localStorage.getItem("authToken"), []);
  const authHeaders = useMemo(
    () =>
      token
        ? {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          }
        : { "Content-Type": "application/json" },
    [token],
  );

  const fetchTransactions = useCallback(
    async (projectId) => {
      if (!projectId) {
        setTransactions([]);
        setSelectedTxIds(new Set());
        return;
      }
      try {
        const res = await fetch(
          `${BASE_URL}/api/transactions/project/${projectId}`,
          { headers: authHeaders },
        );
        if (!res.ok)
          throw new Error(`Failed to fetch transactions (${res.status})`);

        const data = await res.json();
        const list = Array.isArray(data) ? data : data ? [data] : [];
        setTransactions(list);

        setSelectedTxIds((prev) => {
          const activeIds = new Set(list.map((tx) => tx.id));
          return new Set([...prev].filter((id) => activeIds.has(id)));
        });
      } catch (err) {
        console.error("Error fetching transactions:", err);
        setTransactions([]);
      }
    },
    [authHeaders],
  );

  // dropdowns
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [orgRes, projRes, statRes] = await Promise.all([
          fetch(`${BASE_URL}/api/organizations/active/options`, {
            headers: authHeaders,
          }),
          fetch(`${BASE_URL}/api/projects/ids-names`, { headers: authHeaders }),
          fetch(`${BASE_URL}/api/transaction-statuses/active`, {
            headers: authHeaders,
          }),
        ]);

        if (cancelled) return;

        setOrgOptions(orgRes.ok ? await orgRes.json() : []);
        setProjectOptions(projRes.ok ? await projRes.json() : []);
        setStatusOptions(statRes.ok ? await statRes.json() : []);
      } catch (e) {
        if (!cancelled) {
          console.error("Error fetching dropdown options:", e);
          setOrgOptions([]);
          setProjectOptions([]);
          setStatusOptions([]);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authHeaders]);

  useEffect(() => {
    fetchTransactions(selectedProjectId);
  }, [fetchTransactions, selectedProjectId, refreshTrigger]);

  useEffect(() => {
    setFilters(emptyFilters());
  }, [selectedProjectId]);

  useEffect(() => {
    if (editingId === "new" && newRowRef.current) {
      newRowRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [editingId]);

  const financialRefresh = useFinancialRefresh();
  // budgets + cost detail options
  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!selectedProjectId) {
        setCostDetailOptions([]);
        setBudgetOptions([]);
        return;
      }
      setCostDetailOptions([]);
      setBudgetOptions([]);
      try {
        const token = localStorage.getItem("authToken");
        const headers = token ? { Authorization: `Bearer ${token}` } : {};

        const bRes = await fetch(
          `${BASE_URL}/api/budgets/project/${selectedProjectId}`,
          { headers },
        );
        const budgets =
          bRes.ok && bRes.status !== 204 ? await bRes.json() : [];
        const budgetList = Array.isArray(budgets) ? budgets : [];

        if (!cancelled) setBudgetOptions(budgetList);

        const all = [];
        for (const b of budgetList) {
          try {
            const cdRes = await fetch(
              `${BASE_URL}/api/cost-details/by-budget/${b.id}`,
              { headers },
            );
            if (!cdRes.ok || cdRes.status === 204) continue;
            const cds = await cdRes.json();
            if (Array.isArray(cds)) all.push(...cds);
          } catch (error) {
            console.error(
              `Failed to load cost details for budget ${b.id}:`,
              error,
            );
          }
        }

        if (!cancelled) setCostDetailOptions(all);
      } catch (e) {
        console.error("Failed to load budgets/cost detail options:", e);
        if (!cancelled) {
          setCostDetailOptions([]);
          setBudgetOptions([]);
        }
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [selectedProjectId, financialRefresh]);

  const startEdit = (tx) => {
    if (!canEditTransactions || saving || (compact && editingId !== null)) return;
    setEditingId(tx?.id ?? null);
    setExpandedTxId((cur) => (cur === tx.id ? null : cur));

    setEditedValues((prev) => ({
      ...prev,
      [tx.id]: {
        organizationId: tx.organizationId,
        projectId: tx.projectId,
        budgetId: tx.budgetId,
        financierOrganizationId: tx.financierOrganizationId,
        transactionStatusId: tx.transactionStatusId,
        appliedForAmount: tx.appliedForAmount,
        approvedAmount: tx.approvedAmount,
        ownContribution: tx.ownContribution,
        datePlanned: tx.datePlanned,
        okStatus: tx.okStatus,
      },
    }));

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[tx.id];
      return next;
    });
    setFormError("");
  };

  const startCreate = () => {
    if (!canEditTransactions || saving || (compact && editingId !== null)) return;
    setEditingId("new");
    setExpandedTxId(null);

    const eligibleBudgets = approvedBudgetOptions(
      budgetOptions,
      null,
      selectedProjectId,
    );
    const autoBudgetId =
      eligibleBudgets.length === 1 ? eligibleBudgets[0].id : "";

    setEditedValues((prev) => ({
      ...prev,
      new: {
        ...blankTx,
        projectId: selectedProjectId || "",
        budgetId: autoBudgetId,
      },
    }));

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.new;
      return next;
    });
    setFormError("");
  };

  const onChange = (field, value) => {
    setEditedValues((prev) => ({
      ...prev,
      [editingId]: {
        ...prev[editingId],
        [field]: typeof value === "string" && value.trim() === "" ? "" : value,
      },
    }));
  };

  const save = async () => {
    if (!canEditTransactions || saveInProgress.current) return;
    const id = editingId;
    const values = editedValues[id];
    if (!values) return;

    const errors = fundingErrors(values);
    if (Object.keys(errors).length) { setFieldErrors((prev) => ({ ...prev, [id]: errors })); setFormError("Please correct the funding amounts."); return; }
    saveInProgress.current = true;
    setSaving(true);
    const isCreate = id === "new";
    const effectiveProjectId = isCreate
      ? selectedProjectId
      : (values.projectId ?? null);

    setFormError("");
    setFieldErrors((prev) => ({ ...prev, [id]: {} }));

    const payload = {
      organizationId: values.organizationId
        ? Number(values.organizationId)
        : null,
      projectId: effectiveProjectId ? Number(effectiveProjectId) : null,
      budgetId: values.budgetId ? Number(values.budgetId) : null,
      financierOrganizationId: values.financierOrganizationId
        ? Number(values.financierOrganizationId)
        : null,
      transactionStatusId: values.transactionStatusId
        ? Number(values.transactionStatusId)
        : null,
      appliedForAmount: values.appliedForAmount == null || values.appliedForAmount === "" ? null : String(values.appliedForAmount),
      approvedAmount: values.approvedAmount == null || values.approvedAmount === "" ? null : String(values.approvedAmount),
      ownContribution: values.ownContribution || null,
      datePlanned: values.datePlanned || null,
      okStatus: values.okStatus || null,
    };

    try {
      const res = await fetch(
        isCreate
          ? `${BASE_URL}/api/transactions`
          : `${BASE_URL}/api/transactions/${id}`,
        {
          method: isCreate ? "POST" : "PUT",
          headers: authHeaders,
          body: JSON.stringify(payload),
        },
      );

      if (!res.ok) {
        const raw = await res.text().catch(() => "");
        let data = null;
        try {
          data = raw ? JSON.parse(raw) : null;
        } catch {
          // ignore
        }

        if (data?.fieldErrors) {
          setFieldErrors((prev) => ({ ...prev, [id]: data.fieldErrors }));
        }

        setFormError(
          data?.fieldErrors?.id || formatApiError(
            data,
            `Failed to ${isCreate ? "create" : "update"} transaction.`,
          ),
        );
        return;
      }

      if (!isCreate) setHistoryRefreshKeys((current) => ({ ...current, [id]: (current[id] || 0) + 1 }));
      await fetchTransactions(selectedProjectId);
      cancel();
    } catch (err) {
      console.error(err);
      setFormError(
        err.message ||
          `Failed to ${isCreate ? "create" : "update"} transaction.`,
      );
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  };

  const cancel = () => {
    const id = editingId;

    setEditingId(null);
    setEditedValues((prev) => {
      const next = { ...prev };
      delete next.new;
      if (id && next[id]) delete next[id];
      return next;
    });

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.new;
      if (id && next[id]) delete next[id];
      return next;
    });

    setFormError("");
  };

  const remove = async (id) => {
    if (!canDeleteTransactions) return;
    if (!id) return;
    if (!window.confirm("Delete this transaction?")) return;

    try {
      const res = await fetch(`${BASE_URL}/api/transactions/${id}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      if (!res.ok) {
        throw new Error(
          await readApiError(res, "Failed to delete transaction."),
        );
      }

      setSelectedTxIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      await fetchTransactions(selectedProjectId);
      setExpandedTxId((cur) => (cur === id ? null : cur));
    } catch (err) {
      console.error(err);
      setFormError(err.message || "Failed to delete transaction.");
    }
  };

  const submitForApproval = async (tx) => {
    if (!canSubmitTransactionLifecycle(tx, canEditTransactions)) return;

    setFormError("");
    setSubmittingTxId(tx.id);

    try {
      const response = await fetch(
        `${BASE_URL}/api/transactions/${tx.id}/submit`,
        {
          method: "POST",
          headers: authHeaders,
        },
      );
      const raw = await response.text().catch(() => "");
      let data = null;

      try {
        data = raw ? JSON.parse(raw) : null;
      } catch {
        // Keep the fallback error message when the response is not JSON.
      }

      if (!response.ok) {
        setFormError(
          formatApiError(data, "Failed to submit transaction for approval."),
        );
        return;
      }

      if (!data) {
        setFormError(
          "The transaction was submitted, but no updated transaction was returned.",
        );
        return;
      }

      setTransactions((current) =>
        current.map((item) => (item.id === data.id ? data : item)),
      );
    } catch (error) {
      console.error("Error submitting transaction:", error);
      setFormError(
        error?.message || "Unexpected error while submitting transaction.",
      );
    } finally {
      setSubmittingTxId(null);
    }
  };

  const [approvalTarget, setApprovalTarget] = useState(null);

  const reviewTransaction = async (tx, action) => {
    if (!canReviewTransactions || tx.lifecycleStatus !== "SUBMITTED") return;
    if (action === "approve") { setApprovalTarget(tx.id); return; }
    setFormError("");
    setReviewingTxId(tx.id);
    try {
      const response = await fetch(
        `${BASE_URL}/api/transactions/${tx.id}/${action}`,
        { method: "POST", headers: authHeaders },
      );
      const raw = await response.text().catch(() => "");
      let data = null;
      try {
        data = raw ? JSON.parse(raw) : null;
      } catch {
        // Use the fallback message for non-JSON responses.
      }
      if (!response.ok) {
        setFormError(
          formatApiError(data, `Failed to ${action} transaction.`),
        );
        return;
      }
      if (!data) {
        setFormError(
          `The transaction was ${action === "approve" ? "approved" : "returned"}, but no updated transaction was returned.`,
        );
        return;
      }
      setTransactions((current) =>
        current.map((item) => (item.id === data.id ? data : item)),
      );
    } catch (error) {
      console.error(`Error reviewing transaction (${action}):`, error);
      setFormError(error?.message || `Unexpected error while trying to ${action} transaction.`);
    } finally {
      setReviewingTxId(null);
    }
  };

  const { widths: columnWidths, resize: resizeColumn, reset: resetColumn, fittedDefaults } = useColumnWidths("transactions", BASE_COL_WIDTHS, { tableRef, compact });
  const gridCols = useMemo(() => {
    const parts = columnWidths.map((w, i) =>
      visibleCols[i] ? `${w}px` : "0px",
    );
    return parts.join(" ");
  }, [visibleCols, columnWidths]);

  const selectedCount = selectedTxIds.size;
  const selectedContainsLifecycleLocked = transactions.some(
    (transaction) =>
      selectedTxIds.has(transaction.id) &&
      !isTransactionLifecycleEditable(transaction),
  );

  const organizationNamesById = useMemo(
    () =>
      new Map(
        orgOptions.map((organization) => [
          String(organization.id),
          organization.name,
        ]),
      ),
    [orgOptions],
  );

  const projectNamesById = useMemo(
    () =>
      new Map(
        projectOptions.map((project) => [
          String(project.id),
          project.projectName || project.name,
        ]),
      ),
    [projectOptions],
  );

  const statusNamesById = useMemo(
    () =>
      new Map(
        statusOptions.map((status) => [
          String(status.id),
          status.transactionStatusName || status.statusName,
        ]),
      ),
    [statusOptions],
  );

  const budgetLabelsById = useMemo(
    () =>
      new Map(
        budgetOptions.map((budget) => {
          return [String(budget.id), budgetOptionLabel(budget)];
        }),
      ),
    [budgetOptions],
  );

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) =>
      matchesNumberRange(tx.id, filters.id) &&
      matchesText(organizationNamesById.get(String(tx.organizationId)), filters.organization) &&
      matchesText(projectNamesById.get(String(tx.projectId)), filters.project) &&
      matchesText(budgetLabelsById.get(String(tx.budgetId)), filters.budget) &&
      matchesText(organizationNamesById.get(String(tx.financierOrganizationId)), filters.financier) &&
      matchesSelect(tx.transactionStatusId, filters.status) &&
      matchesDecimalRange(tx.appliedForAmount, filters.appliedForAmount) &&
      matchesDecimalRange(tx.approvedAmount, filters.approvedAmount) &&
      matchesSelect(tx.ownContribution, filters.ownContribution) &&
      matchesDateRange(tx.datePlanned, filters.datePlanned) &&
      matchesSelect(tx.okStatus, filters.okStatus)
    );
  }, [budgetLabelsById, filters, organizationNamesById, projectNamesById, transactions]);

  const displayedTransactions = useMemo(() => {
    if (!sortConfig) return filteredTransactions;

    const valueGetters = {
      id: (tx) => (tx?.id == null || tx.id === "" ? null : Number(tx.id)),
      organization: (tx) => {
        const organizationId = tx?.organizationId;
        if (organizationId == null || organizationId === "") return null;
        return (
          organizationNamesById.get(String(organizationId)) ||
          `Organization ${organizationId}`
        );
      },
      project: (tx) => {
        const projectId = tx?.projectId;
        if (projectId == null || projectId === "") return null;
        return projectNamesById.get(String(projectId)) || `Project ${projectId}`;
      },
      budget: (tx) => {
        const budgetId = tx?.budgetId;
        if (budgetId == null || budgetId === "") return null;
        return budgetLabelsById.get(String(budgetId)) || `Budget ${budgetId}`;
      },
      financier: (tx) => {
        const organizationId = tx?.financierOrganizationId;
        if (organizationId == null || organizationId === "") return null;
        return (
          organizationNamesById.get(String(organizationId)) ||
          `Organization ${organizationId}`
        );
      },
      status: (tx) => {
        const statusId = tx?.transactionStatusId;
        if (statusId == null || statusId === "") return null;
        return statusNamesById.get(String(statusId)) || `Status ${statusId}`;
      },
      appliedForAmount: (tx) => decimalUnits(tx?.appliedForAmount),
      approvedAmount: (tx) => decimalUnits(tx?.approvedAmount),
      ownContribution: (tx) => tx?.ownContribution || null,
      datePlanned: (tx) => toSortableDate(tx?.datePlanned),
      okStatus: (tx) => tx?.okStatus || null,
    };

    const getValue = valueGetters[sortConfig.key];
    return getValue
      ? sortRows(filteredTransactions, getValue, sortConfig.direction)
      : filteredTransactions;
  }, [
    budgetLabelsById,
    filteredTransactions,
    organizationNamesById,
    projectNamesById,
    sortConfig,
    statusNamesById,
  ]);

  const toggleSort = (key) => {
    setSortConfig((current) => ({
      key,
      direction:
        current?.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };

  const renderSortHeader = (label, key) => (
    <div className={styles.sortAndFilterHeader}>
      <ActionButton
        type="button"
        className={styles.sortHeaderButton}
        onClick={() => toggleSort(key)}
        aria-label={`Sort by ${label}${
          sortConfig?.key === key
            ? `, currently ${sortConfig.direction === "asc" ? "ascending" : "descending"}`
            : ""
        }`}
      >
        <span>{label}</span>
        {sortConfig?.key === key &&
          (sortConfig.direction === "asc" ? <FiChevronUp /> : <FiChevronDown />)}
      </ActionButton>
      <ColumnFilter
        label={label}
        type={(["id","appliedForAmount","approvedAmount"].includes(key) ? "number" : key === "datePlanned" ? "date" : ["status","ownContribution","okStatus"].includes(key) ? "select" : "text")}
        value={filters[key]}
        options={key === "status" ? statusOptions.map((s) => ({value:s.id,label:s.transactionStatusName})) : ["ownContribution","okStatus"].includes(key) ? [{value:"Yes",label:"Yes"},{value:"No",label:"No"}] : []}
        onApply={(value) => setFilters((current) => ({...current,[key]:value}))}
        onClear={() => setFilters((current) => ({...current,[key]:emptyFilters()[key]}))}
      />
    </div>
  );

  const selectableTransactions = useMemo(
    () => displayedTransactions.filter((tx) => tx?.id != null),
    [displayedTransactions],
  );

  const allVisibleSelected =
    //prevents the select-all checkbox from being checked when the table is empty.
    selectableTransactions.length > 0 &&
    selectableTransactions.every((tx) => selectedTxIds.has(tx.id));

  const toggleSelected = (id, checked) => {
    if (!id) return;

    setSelectedTxIds((prev) => {
      const next = new Set(prev);

      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }

      return next;
    });
  };

  const toggleSelectAllVisible = (checked) => {
    setSelectedTxIds((prev) => {
      const next = new Set(prev);

      selectableTransactions.forEach((tx) => {
        if (checked) {
          next.add(tx.id);
        } else {
          next.delete(tx.id);
        }
      });

      return next;
    });
  };

  const removeSelected = async () => {
    if (!canDeleteTransactions) return;
    const ids = [...selectedTxIds];

    if (ids.length === 0) return;

    if (
      !window.confirm(
        `Delete ${ids.length} selected transaction${ids.length === 1 ? "" : "s"}?`,
      )
    ) {
      return;
    }

    try {
      const res = await fetch(`${BASE_URL}/api/transactions/bulk-delete`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ ids }),
      });

      if (!res.ok) {
        throw new Error(
          await readApiError(res, "Failed to delete selected transactions."),
        );
      }

      setSelectedTxIds(new Set());
      setExpandedTxId((cur) => (ids.includes(cur) ? null : cur));
      await fetchTransactions(selectedProjectId);
    } catch (err) {
      console.error(err);
      setFormError(err.message || "Failed to delete selected transactions.");
    }
  };

  // =========================
  // ✅ EXCEL EXPORT HELPERS
  // =========================

  const excelColors = {
    darkBlue: "FF1F4E78",
    mediumBlue: "FF5B9BD5",
    lightBlue: "FFD9EAF7",
    lightGray: "FFF3F4F6",
    paleGreen: "FFE2F0D9",
    borderGray: "FFD1D5DB",
    white: "FFFFFFFF",
    text: "FF1F2937",
  };

  const sanitizeExcelFilename = (value, maxLength = 50) => {
    /*
     * Keep the downloaded file name short and safe for Windows.
     *
     * This helper:
     * - replaces invalid file-name characters and whitespace with "_";
     * - removes leading and trailing underscores;
     * - limits the resulting text to maxLength characters.
     */
    const cleaned = String(value || "transactions")
      .trim()
      .replace(/[<>:"/\\|?*\s]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, maxLength)
      .replace(/_+$/g, "");

    return cleaned || "transactions";
  };

  const sanitizeExcelText = (value) => {
    /*
     * XLSX worksheets are XML documents internally.
     *
     * Notes, descriptions or names copied from external systems can contain
     * invisible control characters that are not valid in XML 1.0. Excel then
     * reports that sheet1.xml is damaged and attempts to repair the workbook.
     *
     * Keep normal tabs, line breaks and carriage returns, but remove the
     * remaining invalid control characters.
     */
    return String(value ?? "")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
      .trim();
  };

  const formatExcelDate = (value) => {
    if (!value) return "Not specified";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return sanitizeExcelText(value) || "Not specified";
    }

    return date.toLocaleString("sv-SE", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getOrganizationName = (id) => {
    if (id == null || id === "") return "Not specified";

    const organization = orgOptions.find(
      (item) => String(item.id) === String(id),
    );

    return sanitizeExcelText(organization?.name) || `Organization ${id}`;
  };

  const getProjectName = (id) => {
    if (id == null || id === "") return "Not specified";

    const project = projectOptions.find(
      (item) => String(item.id) === String(id),
    );

    return (
      sanitizeExcelText(project?.projectName || project?.name) ||
      `Project ${id}`
    );
  };

  const getTransactionStatusName = (id) => {
    if (id == null || id === "") return "Not specified";

    const status = statusOptions.find((item) => String(item.id) === String(id));

    return (
      sanitizeExcelText(status?.transactionStatusName || status?.statusName) ||
      `Status ${id}`
    );
  };

  const getBudgetLabel = (id) => {
    if (id == null || id === "") return "Not specified";

    const matchingBudget = budgetOptions.find(
      (item) => String(item.id) === String(id),
    );

    if (!matchingBudget) return `Budget ${id}`;

    return sanitizeExcelText(budgetOptionLabel(matchingBudget));
  };

  const applyExcelBorder = (cell) => {
    cell.border = {
      top: {
        style: "thin",
        color: { argb: excelColors.borderGray },
      },
      left: {
        style: "thin",
        color: { argb: excelColors.borderGray },
      },
      bottom: {
        style: "thin",
        color: { argb: excelColors.borderGray },
      },
      right: {
        style: "thin",
        color: { argb: excelColors.borderGray },
      },
    };
  };

  const styleExcelTitle = (cell) => {
    cell.font = {
      bold: true,
      size: 18,
      color: { argb: excelColors.white },
    };

    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: excelColors.darkBlue },
    };

    cell.alignment = {
      vertical: "middle",
      horizontal: "left",
    };
  };

  const styleExcelTableHeader = (row) => {
    row.eachCell((cell) => {
      cell.font = {
        bold: true,
        color: { argb: excelColors.white },
      };

      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: excelColors.darkBlue },
      };

      cell.alignment = {
        vertical: "middle",
        horizontal: "left",
        wrapText: true,
      };

      applyExcelBorder(cell);
    });

    row.height = 30;
  };

  const styleExcelDataRow = (row, index) => {
    row.eachCell((cell) => {
      cell.alignment = {
        vertical: "top",
        horizontal: "left",
        wrapText: true,
      };

      applyExcelBorder(cell);

      if (index % 2 === 1) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: excelColors.lightGray },
        };
      }
    });
  };

  // 📊 Export only the rows currently selected with the transaction checkboxes.
  const handleExportSelected = async () => {
    const selectedTransactions = transactions.filter(
      (transaction) =>
        transaction?.id != null && selectedTxIds.has(transaction.id),
    );

    if (selectedTransactions.length === 0) {
      setFormError("Please select at least one transaction before exporting.");
      return;
    }

    try {
      setExportingSelected(true);
      setFormError("");

      /*
       * The selected transaction rows already contain the latest values loaded
       * by this component. Lookup lists are used to replace relationship IDs
       * with readable organization, project, budget and status names.
       */
      const sortedTransactions = [...selectedTransactions].sort((a, b) => {
        const dateA = a.datePlanned ? new Date(a.datePlanned).getTime() : 0;
        const dateB = b.datePlanned ? new Date(b.datePlanned).getTime() : 0;

        if (dateA !== dateB) return dateA - dateB;

        return Number(a.id || 0) - Number(b.id || 0);
      });

      const get = async path => {
        const response = await fetch(`${BASE_URL}/api/${path}`, { headers: authHeaders, cache: "no-store" });
        if (!response.ok) throw new Error(`Could not verify ${path.split("?")[0]} for export (${response.status}).`);
        return response.json();
      };
      const finance = await loadFinance(get, selectedProjectId, sortedTransactions);
      const allocationResponses = await inBatches(sortedTransactions, async transaction => {
        const rows = await get(`cost-allocations/transaction/${transaction.id}`);
        if (!Array.isArray(rows)) throw new Error(`Missing allocations for transaction ${transaction.id}.`);
        return [transaction.id, rows];
      });

      const allocationsByTransactionId = new Map(allocationResponses);

      /*
       * Resolve a cost-detail ID to the same readable label used by the
       * TransactionAllocations component.
       */
      const getCostDetailLabel = (costDetailId) => {
        const costDetail = costDetailOptions.find(
          (item) => Number(item.costDetailId) === Number(costDetailId),
        );

        const description = sanitizeExcelText(
          costDetail?.costDescription || "No description",
        );

        return costDetail
          ? `${description || "No description"} (CD#${costDetail.costDetailId})`
          : `Cost Detail #${costDetailId} · Name unavailable`;
      };

      const workbook = new ExcelJS.Workbook();

      workbook.creator = "Relief Projects";
      workbook.lastModifiedBy = "Relief Projects";
      workbook.created = new Date();
      workbook.modified = new Date();
      workbook.title = "Selected Transactions";
      workbook.subject =
        `Export of ${sortedTransactions.length} selected transactions ` +
        "with allocations";

      const worksheet = workbook.addWorksheet("Selected Transactions", {
        views: [{ state: "frozen", ySplit: 4 }],
        properties: {
          defaultRowHeight: 20,
        },
        pageSetup: {
          orientation: "landscape",
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          paperSize: 9,
        },
      });

      /*
       * Excel outline settings.
       *
       * ExcelJS officially supports outlineLevelRow as a worksheet property.
       * The individual allocation rows receive outlineLevel = 1 below.
       *
       * Do not assign worksheet.properties.outlineProperties here. That is not
       * a supported property in ExcelJS 4.x and can generate malformed
       * sheet1.xml in Microsoft Excel.
       */
      worksheet.properties.outlineLevelRow = 1;

      worksheet.columns = [
        { key: "transactionId", width: 14 },
        { key: "organization", width: 28 },
        { key: "project", width: 32 },
        { key: "budget", width: 38 },
        { key: "financier", width: 28 },
        { key: "status", width: 22 },
        { key: "applied", width: 17 },
        { key: "approved", width: 17 },
        { key: "ownContribution", width: 17 },
        { key: "datePlanned", width: 22 },
        { key: "review", width: 25 },
      ];

      worksheet.mergeCells("A1:K1");
      worksheet.getCell("A1").value = "Selected Transactions Report";
      styleExcelTitle(worksheet.getCell("A1"));
      worksheet.getRow(1).height = 30;

      const selectedProjectName = getProjectName(selectedProjectId);

      worksheet.mergeCells("A2:K2");
      worksheet.getCell("A2").value =
        `Project: ${selectedProjectName} | Code: ${sanitizeExcelText(finance.code) || "Unavailable"} | ` +
        `Selected transactions: ${sortedTransactions.length} | ` +
        `Exported: ${workbook.created.toLocaleString("sv-SE")}`;

      worksheet.getCell("A2").font = {
        italic: true,
        color: { argb: "FF6B7280" },
      };

      worksheet.getCell("A2").alignment = {
        vertical: "middle",
        horizontal: "left",
      };

      worksheet.mergeCells("A3:K3");
      worksheet.getCell("A3").value =
        "Expand the grouped rows for allocations. See Funding receipts and Payment orders for cash movements. " +
        "Funding labels and OK flags are entered separately from approval.";

      worksheet.getCell("A3").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: excelColors.lightBlue },
      };

      worksheet.getCell("A3").font = {
        italic: true,
        color: { argb: excelColors.text },
      };

      worksheet.getCell("A3").alignment = {
        vertical: "middle",
        horizontal: "left",
        wrapText: true,
      };

      worksheet.getRow(3).height = 34;

      const headerRow = worksheet.getRow(4);

      headerRow.values = [
        "Transaction ID",
        "Organization",
        "Project",
        "Budget",
        "Financier",
        "Approval status",
        "Requested funding",
        "Approved funding",
        "Own Contribution",
        "Date Planned",
        "Approved by",
      ];

      styleExcelTableHeader(headerRow);

      const displayAmount = value => value == null ? "Unavailable"
        : String(value).replace(/(\.\d{3}\d*?)0+$/, "$1");
      sortedTransactions.forEach((transaction, index) => {
        const transactionRow = worksheet.addRow({
          transactionId: transaction.id,
          organization: getOrganizationName(transaction.organizationId),
          project: getProjectName(transaction.projectId),
          budget: `${getBudgetLabel(transaction.budgetId)} | Current currency: ${fundingCurrencyLabel(transaction.fundingCurrency)}`,
          financier: getOrganizationName(transaction.financierOrganizationId),
          status: transaction.lifecycleStatus || "Unavailable",
          applied: fundingExcel(transaction.appliedForAmount),
          approved: fundingExcel(transaction.approvedAmount),
          ownContribution: transaction.ownContribution || "Not specified",
          datePlanned: formatExcelDate(transaction.datePlanned),
          review: sanitizeExcelText(finance.funding[index].approval?.name) || (transaction.lifecycleStatus === "APPROVED" ? "Unavailable" : "-"),
        });

        styleExcelDataRow(transactionRow, index);
        transactionRow.height = 65;

        /*
         * Make the main transaction row visually stronger than its allocation
         * rows so the hierarchy remains clear when a group is expanded.
         */
        transactionRow.eachCell((cell) => {
          cell.font = {
            ...(cell.font || {}),
            bold: true,
          };
        });

        for (let column = 7; column <= 8; column += 1) {
          transactionRow.getCell(column).numFmt = amountFormat;
        }

        const allocations =
          allocationsByTransactionId.get(transaction.id) || [];

        /*
         * Insert one collapsed Excel row group directly below the transaction.
         *
         * outlineLevel = 1 tells Excel that these rows belong to a nested group.
         * hidden = true makes the group collapsed when the workbook opens.
         *
         * Excel displays + / − controls in the row-number margin, allowing the
         * user to expand or collapse these rows similarly to the frontend.
         */
        const allocationHeaderRow = worksheet.addRow([]);

        allocationHeaderRow.outlineLevel = 1;

        /*
         * Hide the grouped allocation rows initially.
         *
         * Because these rows also have outlineLevel = 1, Excel treats them as
         * expandable detail rows and displays its outline controls in the row
         * margin. The transaction row remains visible as the summary row.
         */
        allocationHeaderRow.hidden = true;

        /*
         * Do not merge cells inside outlined rows.
         *
         * Some Excel versions repair worksheets that combine hidden outline
         * rows with several merged ranges. Ordinary cells are more robust and
         * preserve the same expandable hierarchy.
         */
        allocationHeaderRow.getCell(1).value = "Allocations";
        allocationHeaderRow.getCell(2).value = "Cost Detail";
        allocationHeaderRow.getCell(7).value = "Planned Amount";
        allocationHeaderRow.getCell(9).value = "Note";

        for (let column = 1; column <= 11; column += 1) {
          const cell = allocationHeaderRow.getCell(column);

          cell.font = {
            bold: true,
            color: { argb: excelColors.white },
          };

          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: excelColors.mediumBlue },
          };

          cell.alignment = {
            vertical: "middle",
            horizontal: "left",
            wrapText: true,
          };

          applyExcelBorder(cell);
        }

        if (allocations.length === 0) {
          const emptyAllocationRow = worksheet.addRow([]);

          emptyAllocationRow.outlineLevel = 1;
          emptyAllocationRow.hidden = true;

          emptyAllocationRow.getCell(1).value = "↳";
          emptyAllocationRow.getCell(2).value =
            "No allocations for this transaction.";

          for (let column = 1; column <= 11; column += 1) {
            const cell = emptyAllocationRow.getCell(column);

            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: excelColors.lightGray },
            };

            cell.font = {
              italic: true,
              color: { argb: "FF6B7280" },
            };

            cell.alignment = {
              vertical: "top",
              horizontal: "left",
              wrapText: true,
            };

            applyExcelBorder(cell);
          }
        } else {
          const transactionAllocatedTotal = sumAmounts(allocations.map((row) => row.plannedAmount));

          allocations.forEach((allocation, allocationIndex) => {
            const allocationRow = worksheet.addRow([]);

            allocationRow.outlineLevel = 1;
            allocationRow.hidden = true;

            const plannedAmount = fundingExcel(allocation.plannedAmount);


            allocationRow.getCell(1).value =
              allocation.id != null ? `A#${allocation.id}` : "↳";

            allocationRow.getCell(2).value = getCostDetailLabel(
              allocation.costDetailId,
            );

            allocationRow.getCell(7).value = plannedAmount;
            allocationRow.getCell(9).value =
              sanitizeExcelText(allocation.note) || "Not specified";

            worksheet.mergeCells(allocationRow.number, 9, allocationRow.number, 11);
            allocationRow.height = Math.min(405, 17 * Math.max(3,
              Math.ceil(allocationRow.getCell(2).value.length / 23),
              Math.ceil(allocationRow.getCell(9).value.length / 52)));
            allocationRow.getCell(7).numFmt = amountFormat;

            for (let column = 1; column <= 11; column += 1) {
              const cell = allocationRow.getCell(column);

              cell.alignment = {
                vertical: "top",
                horizontal: "left",
                wrapText: true,
              };

              applyExcelBorder(cell);

              if (allocationIndex % 2 === 1) {
                cell.fill = {
                  type: "pattern",
                  pattern: "solid",
                  fgColor: { argb: excelColors.lightGray },
                };
              }
            }
          });

          const allocationTotalRow = worksheet.addRow([]);

          allocationTotalRow.outlineLevel = 1;
          allocationTotalRow.hidden = true;
          allocationTotalRow.height = 60;
          worksheet.mergeCells(allocationTotalRow.number, 9, allocationTotalRow.number, 11);

          allocationTotalRow.getCell(1).value = "TOTAL";
          allocationTotalRow.getCell(2).value =
            `Allocated total for transaction ${transaction.id}`;

          allocationTotalRow.getCell(7).value = fundingExcel(transactionAllocatedTotal);

          allocationTotalRow.getCell(7).numFmt = amountFormat;

          allocationTotalRow.getCell(9).value = `Approved funding: ${displayAmount(transaction.approvedAmount)} | Remaining for allocation: ${displayAmount(remainingFunding(transaction.approvedAmount, transactionAllocatedTotal))} | ${fundingCurrencyLabel(transaction.fundingCurrency)}`;

          for (let column = 1; column <= 11; column += 1) {
            const cell = allocationTotalRow.getCell(column);

            cell.font = { bold: true };

            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FFE2F0D9" },
            };

            cell.alignment = {
              vertical: "middle",
              horizontal: "left",
              wrapText: true,
            };

            applyExcelBorder(cell);
          }
        }
      });

      const totalsNote = worksheet.addRow(["Cross-transaction totals omitted: currencies may differ or be unavailable. Currency labels reflect current budget configuration, not verified historical denomination. Approval is not receipt or settlement."]);
      worksheet.mergeCells(totalsNote.number, 1, totalsNote.number, 11);
      totalsNote.height = 48;
      totalsNote.getCell(1).alignment = { wrapText: true, vertical: "middle" };

      worksheet.autoFilter = {
        from: "A4",
        to: "K4",
      };

      addFinanceSheets(workbook, finance, worksheet.getCell("A2").value, {
        title: styleExcelTitle, header: styleExcelTableHeader, data: styleExcelDataRow,
        clean: sanitizeExcelText, status: getTransactionStatusName,
      });
      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const downloadUrl = URL.createObjectURL(blob);
      const downloadLink = document.createElement("a");

      const code = sanitizeExcelFilename(finance.code || selectedProjectName, 50);

      downloadLink.href = downloadUrl;
      downloadLink.download =
        `${workbook.created.toLocaleDateString("sv-SE")}_${code}_Project-transactions_` +
        `${sortedTransactions.length}_selected.xlsx`;

      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();

      /*
       * Delay cleanup until the browser has started processing the download.
       */
      window.setTimeout(() => {
        URL.revokeObjectURL(downloadUrl);
      }, 0);
    } catch (error) {
      console.error("Failed to export selected transactions:", error);

      setFormError(
        error?.message ||
          "Failed to export the selected transactions to Excel.",
      );
    } finally {
      setExportingSelected(false);
    }
  };

  return (
    <div data-page-shell="wrapper" className={styles.container}>
      {approvalTarget && <ApprovalDialog key={approvalTarget} endpoint={`/api/transactions/${approvalTarget}`}
        recordLabel={namedReference("transaction", approvalTarget, transactions.find(row => String(row.id) === String(approvalTarget))?.transactionDescription)} onCancel={() => setApprovalTarget(null)}
        onRefresh={record => { const updated = record; setTransactions(current => current.map(item => item.id === updated.id ? updated : item)); setHistoryRefreshKeys(keys => ({ ...keys, [updated.id]: (keys[updated.id] || 0) + 1 })); }}
        onSuccess={record => { const updated = record; setTransactions(current => current.map(item => item.id === updated.id ? updated : item)); setHistoryRefreshKeys(keys => ({ ...keys, [updated.id]: (keys[updated.id] || 0) + 1 })); setApprovalTarget(null); }} />}

      <div data-mobile-tile="Transactions" className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.headerText}>
            <h2 className={styles.cardTitle}>Transactions</h2>
            <div className={styles.cardMeta}>
              {selectedProjectId
                ? `${getSelectedProjectName(projects, selectedProjectId)} • ${transactions.length} transaction${transactions.length === 1 ? "" : "s"}`
                : "Select a project to see transactions"}
            </div>
          </div>

          <div data-action-group="header" data-financial-toolbar="true" className={styles.headerActions}>
            {hasActiveFilters && <ClearFiltersButton onClick={() => setFilters(emptyFilters())} />}
            <ActionButton editorBlocked={Boolean(editingId)}
              type="button"
              className={styles.exportInlineBtn}
              onClick={handleExportSelected}
              disabled={selectedCount === 0 || exportingSelected || saving || (compact && editingId !== null)}
              title="Export selected transactions to Excel"
            >
              <FiDownload />
              {exportingSelected
                ? "Exporting..."
                : `Export selected${selectedCount > 0 ? ` (${selectedCount})` : ""}`}
            </ActionButton>

            {canDeleteTransactions && <ActionButton editorBlocked={Boolean(editingId)}
              type="button"
              className={styles.dangerInlineBtn}
              onClick={removeSelected}
              disabled={
                selectedCount === 0 ||
                exportingSelected ||
                selectedContainsLifecycleLocked || saving || (compact && editingId !== null)
              }
              title={
                selectedContainsLifecycleLocked
                  ? "Submitted and approved transactions cannot be deleted"
                  : "Delete selected transactions"
              }
            >
              <FiTrash2></FiTrash2>
              Delete selected {selectedCount > 0 ? `(${selectedCount})` : ""}
            </ActionButton>}
            <div className={styles.columnsBox} hidden={compact}>
              <ActionButton
                type="button"
                className={styles.iconPillBtn}
                onClick={() => setColumnsOpen((v) => !v)}
                aria-label="Toggle columns"
                title="Columns"
              >
                <FiColumns />
                Columns
              </ActionButton>

              {columnsOpen && (
                <div className={styles.columnsPanel}>
                  {headerLabels.map((h, i) => (
                    <label key={h} className={styles.colItem}>
                      <input
                        type="checkbox"
                        checked={visibleCols[i]}
                        disabled={i === 0}
                        onChange={() => toggleCol(i)}
                      />
                      <span>{h}</span>
                      {i === 0 && (
                        <em className={styles.lockNote}> (locked)</em>
                      )}
                    </label>
                  ))}
                </div>
              )}
            </div>
            {canEditTransactions && <ActionButton editorBlocked={Boolean(editingId)}
              type="button"
              className={styles.primaryInlineBtn}
              onClick={startCreate}
              disabled={!selectedProjectId || saving || (compact ? editingId !== null : editingId === "new")}
              title="New Transaction"
            >
              <FiPlus />
              New
            </ActionButton>}
          </div>
        </div>
<GuidanceNote className={styles.sectionDescription} data-tile-description="">Review funding transactions for the selected project. Expand a record to inspect allocations, receipts and activity.</GuidanceNote>

        <details className={styles.fundingHelp}><summary>About funding amounts</summary><p>Requested and approved funding are separate; approval does not mean funds received. Own contribution is a recorded flag, not an amount or percentage.</p></details>
        {formError && (
          <ErrorBanner message={formError} onDismiss={() => setFormError("")} />
        )}

        <div
          className={styles.table}
          style={{ "--tx-grid-cols": gridCols }}
          ref={tableRef}
        >
          <FilterContainer {...(compact ? { className: styles.filterDisclosure } : {})}>
          {compact && <summary>Sort, filter &amp; select</summary>}
          <fieldset aria-label="Transaction controls" disabled={compact && (editingId !== null || saving)} className={`${styles.gridRow} ${styles.headerRow}`}>
            {headerLabels.map((h, i) => (
              <div
                key={h}
                style={i > 0 ? { position: "relative", paddingRight: 10 } : undefined}
                className={`${styles.headerCell} ${
                  i === 0 ? styles.stickyColHeader : ""
                } ${!compact && !visibleCols[i] ? styles.hiddenCol : ""} ${
                  i === 0 ? styles.actionsCol : ""
                }`}
              >
                {i === 0 ? (
                  <div className={styles.headerActionsCell}>
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={(e) => toggleSelectAllVisible(e.target.checked)}
                      disabled={selectableTransactions.length === 0}
                      title="Select all visible transactions"
                      aria-label="Select all visible transactions"
                    />
                    <span>{h}</span>
                  </div>
                ) : HEADER_SORT_KEYS[i] ? (
                  renderSortHeader(h, HEADER_SORT_KEYS[i])
                ) : (
                  h
                )}
                {!compact && visibleCols[i] && <ColumnResize label={h} width={columnWidths[i]} defaultWidth={fittedDefaults[i]} onReset={() => resetColumn(i)} onResize={width => resizeColumn(i, width)} />}
              </div>
            ))}
          </fieldset>
          </FilterContainer>

          {canEditTransactions && editingId === "new" && (
            <Transaction
              compact={compact}
              saving={saving}
              editingLocked={compact && editingId !== null}
              tx={{
                id: "new",
                ...blankTx,
                projectId: selectedProjectId || "",
              }}
              isEditing
              editedValues={editedValues.new}
              onChange={onChange}
              onSave={save}
              onCancel={cancel}
              onDelete={() => {}}
              isSelected={false}
              onSelectChange={() => {}}
              selectionDisabled
              organizations={orgOptions}
              projects={projectOptions}
              statuses={statusOptions}
              budgets={approvedBudgetOptions(
                budgetOptions,
                null,
                selectedProjectId,
              )}
              visibleCols={visibleCols}
              isEven={false}
              fieldErrors={fieldErrors.new || {}}
              rowRef={newRowRef}
              canEdit={canEditTransactions}
              canDelete={canDeleteTransactions}
              canManageAllocations={canManageAllocations}
            />
          )}

          {!selectedProjectId ? (
            <p className={styles.noData}>
              Select a project to see transactions.
            </p>
          ) : transactions.length === 0 ? (
            <p className={styles.noData}>No transactions for this project.</p>
          ) : displayedTransactions.length === 0 ? (
            <EmptyState className={styles.noData}>No transactions match your filters.</EmptyState>
          ) : (
            <MobileRecordDeck initialIndex={closeoutTarget?.record ? displayedTransactions.findIndex(row => String(row.id) === closeoutTarget.record) : 0} key={selectedProjectId} label="Transaction" locked={editingId !== null || saving} creating={editingId === "new"}>
            {displayedTransactions.map((tx, idx) => (
              <Transaction
              compact={compact}
              saving={saving}
              editingLocked={compact && editingId !== null}
                key={tx.id}
                tx={tx}
                isEven={idx % 2 === 0}
                isEditing={editingId === tx.id}
                editedValues={editedValues[tx.id]}
                onEdit={() => startEdit(tx)}
                onChange={onChange}
                onSave={save}
                onCancel={cancel}
                onDelete={remove}
                isSelected={selectedTxIds.has(tx.id)}
                onSelectChange={toggleSelected}
                selectionDisabled={editingId === tx.id}
                organizations={orgOptions}
                projects={projectOptions}
                statuses={statusOptions}
                budgets={approvedBudgetOptions(
                  budgetOptions,
                  tx.budgetId,
                  selectedProjectId,
                )}
                visibleCols={visibleCols}
                fieldErrors={fieldErrors[tx.id] || {}}
                expanded={expandedTxId === tx.id}
                onToggleAllocations={() =>
                  setExpandedTxId((cur) => (cur === tx.id ? null : tx.id))
                }
                costDetailOptions={costDetailsForBudget(
                  costDetailOptions,
                  tx.budgetId,
                )}
                canEdit={canEditTransactions && isTransactionLifecycleEditable(tx)}
                canDelete={canDeleteTransactions && isTransactionLifecycleEditable(tx)}
                canManageAllocations={canManageAllocations && isTransactionLifecycleEditable(tx)}
                canSubmitLifecycle={canEditTransactions}
                onSubmitLifecycle={() => submitForApproval(tx)}
                isSubmittingLifecycle={submittingTxId === tx.id}
                canReviewLifecycle={canReviewTransactions}
                onApproveLifecycle={() => reviewTransaction(tx, "approve")}
                onReturnLifecycle={() => setReturnTarget(tx.id)}
                isReviewingLifecycle={reviewingTxId === tx.id}
                onAllocationMutationSuccess={() => {
                  setHistoryRefreshKeys((current) => ({ ...current, [tx.id]: (current[tx.id] || 0) + 1 }));
                }}
                onReceiptMutationSuccess={async () => {
                  setHistoryRefreshKeys((current) => ({ ...current, [tx.id]: (current[tx.id] || 0) + 1 }));
                  try {
                    const response = await fetch(`${BASE_URL}/api/transactions/${tx.id}`, { headers: authHeaders, cache: "no-store" });
                    if (response.ok) {
                      const current = await response.json();
                      setTransactions((previous) => previous.map(item => item.id === tx.id ? current : item));
                    }
                  } catch { /* Receipt eligibility stays authoritative; preserve any open draft. */ }
                }}
                historyRefreshKey={historyRefreshKeys[tx.id] || 0}
              />
            ))}
            </MobileRecordDeck>
          )}

        </div>
      </div>
      {returnTarget && canReviewTransactions && transactions.some((tx) => tx.id === returnTarget && tx.lifecycleStatus === "SUBMITTED") &&
        <ReturnReasonDialog key={returnTarget} endpoint={`/api/transactions/${returnTarget}/return`}
          recordLabel={namedReference("transaction", returnTarget, transactions.find(row => String(row.id) === String(returnTarget))?.transactionDescription)} onCancel={() => setReturnTarget(null)}
          onSuccess={(updated) => {
            setTransactions((current) => current.map((item) => item.id === updated.id ? updated : item));
            setFormError(""); setReturnTarget(null);
          }} />}
    </div>
  );
};

export default Transactions;
