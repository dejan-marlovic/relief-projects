import useDateEditing from "../../../hooks/useDateEditing";
import InlineStatus from "../../../components/InlineStatus/InlineStatus";
import RecordHeader from "../../../components/RecordHeader/RecordHeader";
import RecordCard, { RecordCardActions } from "../../../components/RecordCard/RecordCard";
import GuidanceNote from "../../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../../components/ActionButton/ActionButton";
import RecordIcon from "../../../components/RecordIcon/RecordIcon";
import { namedReference } from "../../../utils/recordLabels";
import useArchivedProject from "../../../hooks/useArchivedProject";
import { FinancialReviewAttribution } from "../../../components/ReviewAttribution/ReviewAttribution";
import SearchableSelect from "../../../components/SearchableSelect/SearchableSelect";
import ApprovalDialog from "../../../components/ApprovalDialog/ApprovalDialog";
import { notifySuccess } from "../../../utils/successNotifications";
import { budgetFinancialRole, financialReferenceEligible } from "../../../utils/budgetRevisions";
import { FinancialTimeline, FinancialStep } from "../../../components/RecordActivity/FinancialTimeline";
import { RevisionPanel } from "../../../components/BudgetRevisions/BudgetRevisions";
import { appFetch as fetch } from "../../../utils/appFetch";
import BudgetPlanning from "../../../components/BudgetPlanning/BudgetPlanning";
import BudgetCurrencyDialog from "../../../components/BudgetCurrencyDialog/BudgetCurrencyDialog";
import { budgetLimitError } from "../../../utils/budgetLimit";
import { normalizeBudgetName, budgetNameError } from "../../../utils/budgetDisplay";
import { addDecimals, excelDecimal } from "../../../utils/budgetCalculations";
import React, { useCallback, useEffect, useState, useRef } from "react";
import ExcelJS from "exceljs";
import styles from "./Budget.module.scss";
import CostDetails from "./CostDetails/CostDetails";
import RecordHistory from "../../../components/RecordHistory/RecordHistory";
import FinancialDocuments from "../../../components/FinancialDocuments/FinancialDocuments";
import ReturnReasonDialog from "../../../components/ReturnReasonDialog/ReturnReasonDialog";

// ✅ Icons (same style as Project)
import {
  FiSave,
  FiTrash2,
  FiAlertCircle,
  FiDownload,
  FiSend,
  FiCheck,
  FiCornerUpLeft,
} from "react-icons/fi";

import { BASE_URL } from "../../../config/api"; // adjust path if needed
import { useAuth } from "../../../context/AuthContext";
import { formatApiError, readApiError } from "../../../utils/apiErrors";
import ErrorBanner from "../../../components/ErrorBanner/ErrorBanner";
import { useUnsavedChange } from "../../../context/UnsavedChangesContext";

const Budget = ({ budget: initialBudget, onUpdate, onDelete, onRevisionsChanged }) => {
  const { hasRole, hasAnyRole } = useAuth();
  const archivedProject = useArchivedProject(initialBudget?.projectId);
  const hasBudgetEditorRole = !archivedProject && hasAnyRole("ADMIN", "FINANCE");
  const hasBudgetReviewerRole = !archivedProject && hasAnyRole("ADMIN", "APPROVER");
  const formatDate = (dateString) =>
    dateString ? dateString.slice(0, 16) : "";

  const [savedBudget, setSavedBudget] = useState(initialBudget || {});
  const [childEditing, setChildEditing] = useState(false);
  const [recalculationMessage, setRecalculationMessage] = useState("");
  const [normalizeMissingInputs, setNormalizeMissingInputs] = useState(false);
  const [budget, setBudget] = useState(initialBudget || {});
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const { canCreateFundingTransaction, financialReferenceEligible: referenceEligible, eligibleForFinancialUse } = initialBudget || {};
  useEffect(() => {
    const policy = { canCreateFundingTransaction, financialReferenceEligible: referenceEligible, eligibleForFinancialUse };
    setSavedBudget(old => ({ ...old, ...policy }));
    setBudget(old => ({ ...old, ...policy }));
  }, [canCreateFundingTransaction, referenceEligible, eligibleForFinancialUse]);
  const refreshChildHistory = useCallback(() => setHistoryRefreshKey((value) => value + 1), []);
  const [currencies, setCurrencies] = useState([]);
  const [exchangeRates, setExchangeRates] = useState([]);
  const [refreshCostDetailsTrigger, setRefreshCostDetailsTrigger] = useState(0);

  const saveLock = useRef(false);
  const conflictBudget = useRef(null);
  const saveLatest = useRef(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewAction, setReviewAction] = useState("");
  const [returnOpen, setReturnOpen] = useState(false);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [exportingBudget, setExportingBudget] = useState(false);

  // 🔴 form-level + field-level errors
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({}); // { fieldName: "Message" }

  const lifecycleStatus = budget.lifecycleStatus || "DRAFT";
  const isBudgetEditable = ["DRAFT", "RETURNED"].includes(lifecycleStatus);
  const canEditBudget = hasBudgetEditorRole && isBudgetEditable;
  const canDeleteBudget = !archivedProject && hasRole("ADMIN") && isBudgetEditable;
  const canSubmitBudget =
    canEditBudget;
  const canReviewBudget =
    hasBudgetReviewerRole && lifecycleStatus === "SUBMITTED";
  const lifecycleLabel =
    {
      DRAFT: "Draft",
      SUBMITTED: "Submitted",
      APPROVED: "Approved",
      RETURNED: "Returned",
    }[lifecycleStatus] || lifecycleStatus;

  useUnsavedChange(`budget-${budget?.id || "unknown"}`, hasUnsavedChanges || loading || submitting || Boolean(reviewAction) || childEditing || currencyOpen);

  const triggerRefreshCostDetails = () =>
    setRefreshCostDetailsTrigger((prev) => prev + 1);

  // 🔎 helper: find currency name by id
  const getCurrencyNameById = (id) => {
    if (!id || !currencies || currencies.length === 0) return "";
    const numericId = typeof id === "string" ? Number(id) : id;
    return currencies.find((c) => c.id === numericId)?.name || "";
  };

  const findCurrencyIdByName = (name) => {
    if (!name || !currencies || currencies.length === 0) return null;
    return currencies.find(
      (c) => (c.name || "").toUpperCase() === name.toUpperCase(),
    )?.id;
  };

  // 💱 format: "1 USD → 10.50 SEK"
  const formatRateLabel = (r) => {
    const baseName = getCurrencyNameById(r.baseCurrencyId) || r.baseCurrencyId;
    const quoteName =
      getCurrencyNameById(r.quoteCurrencyId) || r.quoteCurrencyId;
    return `1 ${baseName} → ${r.rate} ${quoteName}`;
  };

  // Filter rates for a specific currency pair
  const filterRatesForPair = (baseCurrencyId, quoteCurrencyId) => {
    if (!baseCurrencyId || !exchangeRates.length) return [];
    const baseNum =
      typeof baseCurrencyId === "string"
        ? Number(baseCurrencyId)
        : baseCurrencyId;
    const quoteNum =
      typeof quoteCurrencyId === "string"
        ? Number(quoteCurrencyId)
        : quoteCurrencyId;

    return exchangeRates.filter(
      (r) => r.baseCurrencyId === baseNum && (!quoteCurrencyId || r.quoteCurrencyId === quoteNum) && Number(r.rate) > 0 && (r.baseCurrencyId !== r.quoteCurrencyId || Number(r.rate) === 1),
    );
  };

  // 🔄 Fetch: Currencies
  const fetchCurrencies = async (token) => {
    const response = await fetch(`${BASE_URL}/api/currencies/active`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return await response.json();
  };

  // 🔄 Fetch: Exchange Rates
  const fetchExchangeRates = async (token) => {
    const response = await fetch(`${BASE_URL}/api/exchange-rates/active`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return await response.json();
  };

  // ✅ Fetch both currencies and rates in parallel on mount
  useEffect(() => {
    const token = localStorage.getItem("authToken");

    const fetchFormData = async () => {
      try {
        const [currenciesData, exchangeRatesData] = await Promise.all([
          fetchCurrencies(token),
          fetchExchangeRates(token),
        ]);
        setCurrencies(Array.isArray(currenciesData) ? currenciesData : []);
        setExchangeRates(
          Array.isArray(exchangeRatesData) ? exchangeRatesData : [],
        );
      } catch (error) {
        console.error("Failed to fetch currency or exchange rate data", error);
        setCurrencies([]);
        setExchangeRates([]);
      }
    };

    fetchFormData();
  }, []);

  // 🔧 Field error helpers
  const getFieldError = (fieldName) => fieldErrors?.[fieldName];
  const hasError = (fieldName) => Boolean(fieldErrors?.[fieldName]);

  const inputClass = (fieldName) =>
    `${styles.textInput} ${hasError(fieldName) ? styles.inputError : ""}`;

  // Names for fixed reporting currencies (for display only)
  const sekName = getCurrencyNameById(budget.reportingCurrencySekId || exchangeRates.find((rate) => String(rate.id) === String(budget.reportingExchangeRateSekId))?.quoteCurrencyId) || "Reporting";
  const eurName = getCurrencyNameById(budget.reportingCurrencyEurId) || "EUR";

  // IDs of special currencies
  const gbpCurrencyId = findCurrencyIdByName("GBP");

  // Rate lists for each dropdown
  const localToGbpRates =
    budget.localCurrencyId && gbpCurrencyId
      ? filterRatesForPair(budget.localCurrencyId, gbpCurrencyId)
      : [];

  const localToSekRates =
    budget.localCurrencyId
      ? filterRatesForPair(
          budget.localCurrencyId,
          budget.reportingCurrencySekId,
        )
      : [];

  const localToEurRates =
    budget.localCurrencyId && (budget.reportingCurrencyEurId || findCurrencyIdByName("EUR"))
      ? filterRatesForPair(
          budget.localCurrencyId,
          budget.reportingCurrencyEurId || findCurrencyIdByName("EUR"),
        )
      : [];

  // =========================
  // ✅ EXCEL EXPORT HELPERS
  // =========================

  const excelColors = {
    darkBlue: "FF1F4E78",
    mediumBlue: "FF5B9BD5",
    lightBlue: "FFD9EAF7",
    lightGray: "FFF3F4F6",
    paleGreen: "FFE2F0D9",
    paleYellow: "FFFFF2CC",
    borderGray: "FFD1D5DB",
    white: "FFFFFFFF",
    text: "FF1F2937",
  };

  const safeExcelValue = (value) => {
    if (value == null || value === "") return "Not specified";
    return value;
  };


  const formatExcelDate = (value) => {
    if (!value) return "Not specified";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return String(value);
    }

    return date.toLocaleString("sv-SE", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const sanitizeExcelFilename = (value, maxLength = 50) => {
    /*
     * Windows has limits for both the file name and the complete file path.
     * A long budget description can therefore make the generated Excel file
     * difficult or impossible to open after it has been downloaded.
     *
     * This helper:
     * - replaces invalid file-name characters and whitespace with "_";
     * - removes leading and trailing underscores;
     * - limits the resulting text to maxLength characters;
     * - removes underscores left at the end after truncation.
     */
    const cleaned = String(value || "budget")
      .trim()
      .replace(/[<>:"/\\|?*\s]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, maxLength)
      .replace(/_+$/g, "");

    return cleaned || "budget";
  };

  const getExchangeRateById = (id) => {
    if (!id || !Array.isArray(exchangeRates)) return null;

    const numericId = typeof id === "string" ? Number(id) : id;

    return (
      exchangeRates.find((rate) => Number(rate.id) === Number(numericId)) ||
      null
    );
  };

  const getExportRateLabel = (id) => {
    const rateObject = getExchangeRateById(id);

    if (!rateObject) return "Not specified";

    return formatRateLabel(rateObject);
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

  const styleExcelSection = (cell) => {
    cell.font = {
      bold: true,
      size: 12,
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

  const styleExcelTotalRow = (row, fillColor) => {
    row.eachCell((cell) => {
      cell.font = { bold: true };

      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: fillColor },
      };

      cell.alignment = {
        vertical: "middle",
        horizontal: "left",
        wrapText: true,
      };

      applyExcelBorder(cell);
    });
  };

  // 📊 Export this budget and all its saved cost details to Excel.
  const handleExportBudget = async () => {
    if (!budget?.id) {
      setFormError("Please select a budget before exporting.");
      return;
    }

    try {
      setExportingBudget(true);
      setFormError("");

      const token = localStorage.getItem("authToken");

      if (!token) {
        throw new Error("Authentication token is missing.");
      }

      /*
       * Fetch the latest saved records at export time.
       * This makes the workbook reflect the database rather than a cost-detail
       * row that may still be open and unsaved in the browser.
       */
      const [
        costDetailsResponse,
        costTypesResponse,
        costsResponse,
        projectsResponse,
      ] = await Promise.all([
        fetch(`${BASE_URL}/api/cost-details/by-budget/${budget.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${BASE_URL}/api/cost-types/active`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${BASE_URL}/api/costs/active`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        /*
         * Fetch the lightweight project list so the exported budget can show
         * the readable project name instead of only the project ID.
         */
        fetch(`${BASE_URL}/api/projects/ids-names`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (!costDetailsResponse.ok) {
        throw new Error("Failed to load cost details for export.");
      }

      if (!costTypesResponse.ok) {
        throw new Error("Failed to load cost types for export.");
      }

      if (!costsResponse.ok) {
        throw new Error("Failed to load cost categories for export.");
      }

      if (!projectsResponse.ok) {
        throw new Error("Failed to load project names for export.");
      }

      const [costDetailsData, costTypesData, costsData, projectsData] =
        await Promise.all([
          costDetailsResponse.json(),
          costTypesResponse.json(),
          costsResponse.json(),
          projectsResponse.json(),
        ]);

      const savedCostDetails = Array.isArray(costDetailsData)
        ? costDetailsData
        : [];

      const exportCostTypes = Array.isArray(costTypesData) ? costTypesData : [];

      const exportCosts = Array.isArray(costsData) ? costsData : [];

      const exportProjects = Array.isArray(projectsData) ? projectsData : [];

      /*
       * Resolve the budget's project ID to the readable project name.
       *
       * The ids-names endpoint normally returns objects shaped like:
       *
       * {
       *   id,
       *   projectName
       * }
       *
       * A fallback containing the ID is kept in case the project cannot be
       * found, for example if it was archived or removed from the active list.
       */
      const matchingProject = exportProjects.find(
        (project) => String(project.id) === String(budget.projectId),
      );

      const projectName =
        matchingProject?.projectName ||
        matchingProject?.name ||
        (budget.projectId ? `Project ${budget.projectId}` : "Not specified");

      const getCostTypeName = (id) =>
        exportCostTypes.find((type) => Number(type.id) === Number(id))
          ?.costTypeName || `Unknown Type ${id ?? ""}`.trim();

      const getCostCategoryName = (id) =>
        exportCosts.find((cost) => Number(cost.id) === Number(id))?.costName ||
        `Unknown Category ${id ?? ""}`.trim();

      /*
       * Group rows in the same hierarchy used by CostDetails:
       *
       * Cost type
       *   └── Cost category
       *         └── Cost-detail rows
       */
      const groupedCostDetails = {};

      savedCostDetails.forEach((costDetail) => {
        const typeId = String(costDetail.costTypeId ?? "unknown");
        const categoryId = String(costDetail.costId ?? "unknown");

        if (!groupedCostDetails[typeId]) {
          groupedCostDetails[typeId] = {};
        }

        if (!groupedCostDetails[typeId][categoryId]) {
          groupedCostDetails[typeId][categoryId] = [];
        }

        groupedCostDetails[typeId][categoryId].push(costDetail);
      });

      const workbook = new ExcelJS.Workbook();

      workbook.creator = "Relief Projects";
      workbook.lastModifiedBy = "Relief Projects";
      workbook.created = new Date();
      workbook.modified = new Date();
      workbook.title = `Budget ${budget.id}`;
      workbook.subject = `Budget export for budget ${budget.id}`;

      const worksheet = workbook.addWorksheet("Budget Report", {
        views: [{ state: "frozen", ySplit: 2 }],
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

      worksheet.columns = [
        { key: "description", width: 34 },
        { key: "type", width: 22 },
        { key: "category", width: 25 },
        { key: "units", width: 13 },
        { key: "periods", width: 13 },
        { key: "unitPrice", width: 15 },
        { key: "percentage", width: 14 },
        { key: "local", width: 17 },
        { key: "sek", width: 17 },
        { key: "gbp", width: 17 },
        { key: "eur", width: 17 },
      ];

      worksheet.mergeCells("A1:K1");
      worksheet.getCell("A1").value = `Budget ${budget.id} Report`;
      styleExcelTitle(worksheet.getCell("A1"));
      worksheet.getRow(1).height = 30;

      worksheet.mergeCells("A2:K2");
      worksheet.getCell("A2").value =
        `Exported: ${new Date().toLocaleString("sv-SE")} | ` +
        `Project: ${projectName}`;

      worksheet.getCell("A2").font = {
        italic: true,
        color: { argb: "FF6B7280" },
      };

      worksheet.getCell("A2").alignment = {
        vertical: "middle",
        horizontal: "left",
      };

      let currentRow = 4;

      /*
       * Adds one field to the wide, landscape-style budget header.
       *
       * The label occupies a merged range on one row and the value occupies
       * the same merged columns directly underneath it.
       *
       * Example with startColumn 1 and endColumn 2:
       *
       * A5:B5  Budget ID
       * A6:B6  12
       */
      const addLandscapeHeaderField = (
        label,
        value,
        labelRow,
        valueRow,
        startColumn,
        endColumn,
      ) => {
        worksheet.mergeCells(labelRow, startColumn, labelRow, endColumn);
        worksheet.mergeCells(valueRow, startColumn, valueRow, endColumn);

        const labelCell = worksheet.getCell(labelRow, startColumn);
        const valueCell = worksheet.getCell(valueRow, startColumn);

        labelCell.value = label;
        valueCell.value = safeExcelValue(value);

        labelCell.font = {
          bold: true,
          color: { argb: excelColors.text },
        };

        labelCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: excelColors.lightBlue },
        };

        labelCell.alignment = {
          vertical: "middle",
          horizontal: "left",
          wrapText: true,
        };

        valueCell.alignment = {
          vertical: "top",
          horizontal: "left",
          wrapText: true,
        };

        applyExcelBorder(labelCell);
        applyExcelBorder(valueCell);
      };

      worksheet.mergeCells(`A${currentRow}:K${currentRow}`);
      worksheet.getCell(`A${currentRow}`).value = "Budget Header";
      styleExcelSection(worksheet.getCell(`A${currentRow}`));
      currentRow += 1;

      /*
       * LANDSCAPE HEADER — FIRST BAND
       *
       * Five fields are placed across the full worksheet width.
       * Each field uses two columns:
       *
       * A:B | C:D | E:F | G:H | I:J
       */
      const firstLabelRow = currentRow;
      const firstValueRow = currentRow + 1;

      addLandscapeHeaderField(
        "Budget ID / Revision",
        budget.revisionFamilyId ? `${budget.id} / Revision ${budget.revisionNumber} / ${budgetFinancialRole(budget)}` : budget.id,
        firstLabelRow,
        firstValueRow,
        1,
        2,
      );

      addLandscapeHeaderField(
        "Project Name",
        projectName,
        firstLabelRow,
        firstValueRow,
        3,
        4,
      );

      addLandscapeHeaderField(
        "Preparation Date",
        formatExcelDate(budget.budgetPreparationDate),
        firstLabelRow,
        firstValueRow,
        5,
        6,
      );

      addLandscapeHeaderField(
        `Budget limit (${getCurrencyNameById(savedBudget.localCurrencyId) || "unknown currency"})${String(savedBudget.budgetLimitCurrencyId) === String(savedBudget.localCurrencyId) && savedBudget.budgetLimitCurrencyId ? "" : " — unconfirmed meaning"}`,
        excelDecimal(savedBudget.totalAmount),
        firstLabelRow,
        firstValueRow,
        7,
        8,
      );

      addLandscapeHeaderField(
        "Local Currency",
        getCurrencyNameById(budget.localCurrencyId),
        firstLabelRow,
        firstValueRow,
        9,
        10,
      );

      // Budget Total starts in G on the value row.
      worksheet.getCell(firstValueRow, 7).numFmt = "#,##0.000";

      worksheet.getRow(firstLabelRow).height = 24;
      worksheet.getRow(firstValueRow).height = 30;

      currentRow += 3;

      /*
       * LANDSCAPE HEADER — SECOND BAND
       *
       * The description receives extra width, while the three exchange-rate
       * fields are displayed beside it across the same landscape header.
       *
       * A:D | E:F | G:H | I:J
       */
      const secondLabelRow = currentRow;
      const secondValueRow = currentRow + 1;

      addLandscapeHeaderField(
        "Description",
        budget.budgetDescription,
        secondLabelRow,
        secondValueRow,
        1,
        4,
      );

      addLandscapeHeaderField(
        "Local → GBP",
        getExportRateLabel(budget.localExchangeRateToGbpId),
        secondLabelRow,
        secondValueRow,
        5,
        6,
      );

      addLandscapeHeaderField(
        `Local → ${sekName}`,
        getExportRateLabel(budget.reportingExchangeRateSekId),
        secondLabelRow,
        secondValueRow,
        7,
        8,
      );

      addLandscapeHeaderField(
        "Local → EUR",
        getExportRateLabel(budget.reportingExchangeRateEurId),
        secondLabelRow,
        secondValueRow,
        9,
        10,
      );

      worksheet.getRow(secondLabelRow).height = 24;
      worksheet.getRow(secondValueRow).height = 48;

      currentRow += 3;

      worksheet.mergeCells(`A${currentRow}:K${currentRow}`);
      worksheet.getCell(`A${currentRow}`).value = "Cost Details";
      styleExcelSection(worksheet.getCell(`A${currentRow}`));
      currentRow += 1;

      const columnHeaders = [
        "Description",
        "Type",
        "Category",
        "Units",
        "Periods",
        "Unit Price",
        "Allocated %",
        "Local",
        sekName,
        "GBP",
        "EUR",
      ];

      const amountKeys = [
        "amountLocalCurrency",
        "amountReportingCurrency",
        "amountGBP",
        "amountEuro",
      ];

      const grandTotals = {
        local: 0,
        sek: 0,
        gbp: 0,
        eur: 0,
      };

      const sortedTypeEntries = Object.entries(groupedCostDetails).sort(
        ([typeIdA], [typeIdB]) =>
          getCostTypeName(typeIdA).localeCompare(getCostTypeName(typeIdB)),
      );

      if (sortedTypeEntries.length === 0) {
        worksheet.mergeCells(`A${currentRow}:K${currentRow}`);
        worksheet.getCell(`A${currentRow}`).value =
          "There are no cost details for this budget.";

        worksheet.getCell(`A${currentRow}`).font = {
          italic: true,
          color: { argb: "FF6B7280" },
        };

        worksheet.getCell(`A${currentRow}`).alignment = {
          vertical: "middle",
          horizontal: "left",
        };
      } else {
        sortedTypeEntries.forEach(([typeId, categoryGroups]) => {
          const typeName = getCostTypeName(typeId);

          worksheet.mergeCells(`A${currentRow}:K${currentRow}`);
          const typeCell = worksheet.getCell(`A${currentRow}`);
          typeCell.value = typeName;
          typeCell.font = {
            bold: true,
            size: 13,
            color: { argb: excelColors.white },
          };
          typeCell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF4472C4" },
          };
          typeCell.alignment = {
            vertical: "middle",
            horizontal: "left",
          };
          currentRow += 1;

          const typeTotals = {
            local: 0,
            sek: 0,
            gbp: 0,
            eur: 0,
          };

          const sortedCategoryEntries = Object.entries(categoryGroups).sort(
            ([categoryIdA], [categoryIdB]) =>
              getCostCategoryName(categoryIdA).localeCompare(
                getCostCategoryName(categoryIdB),
              ),
          );

          sortedCategoryEntries.forEach(([categoryId, categoryItems]) => {
            const categoryName = getCostCategoryName(categoryId);

            worksheet.mergeCells(`A${currentRow}:K${currentRow}`);

            const categoryCell = worksheet.getCell(`A${currentRow}`);

            categoryCell.value = categoryName;
            categoryCell.font = {
              bold: true,
              size: 11,
              color: { argb: excelColors.text },
            };

            categoryCell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: excelColors.lightBlue },
            };

            categoryCell.alignment = {
              vertical: "middle",
              horizontal: "left",
            };

            currentRow += 1;

            const headerRow = worksheet.getRow(currentRow);

            columnHeaders.forEach((header, index) => {
              headerRow.getCell(index + 1).value = header;
            });

            styleExcelTableHeader(headerRow);
            currentRow += 1;

            const categoryTotals = {
              local: 0,
              sek: 0,
              gbp: 0,
              eur: 0,
            };

            categoryItems.forEach((item, index) => {
              const row = worksheet.getRow(currentRow);

              row.values = [
                safeExcelValue(item.costDescription),
                typeName,
                categoryName,
                excelDecimal(item.noOfUnits),
                excelDecimal(item.frequencyMonths),
                excelDecimal(item.unitPrice),
                excelDecimal(item.percentageCharging),
                excelDecimal(item.amountLocalCurrency),
                excelDecimal(item.amountReportingCurrency),
                excelDecimal(item.amountGBP),
                excelDecimal(item.amountEuro),
              ];

              styleExcelDataRow(row, index);

              /*
               * Numeric columns:
               * D = units, E = periods, F = unit price, G = allocation percentage,
               * H:K = saved calculated amounts.
               */
              for (let column = 4; column <= 11; column += 1) {
                row.getCell(column).numFmt = "#,##0.000";
              }

              row.getCell(4).numFmt = "#,##0.############";
              row.getCell(5).numFmt = "0";
              row.getCell(6).numFmt = "#,##0.############";
              row.getCell(7).numFmt = '0.############"%"';

              categoryTotals.local = addDecimals(categoryTotals.local, item[amountKeys[0]] ?? "0");
              categoryTotals.sek = addDecimals(categoryTotals.sek, item[amountKeys[1]] ?? "0");
              categoryTotals.gbp = addDecimals(categoryTotals.gbp, item[amountKeys[2]] ?? "0");
              categoryTotals.eur = addDecimals(categoryTotals.eur, item[amountKeys[3]] ?? "0");

              currentRow += 1;
            });

            const categoryTotalRow = worksheet.getRow(currentRow);

            categoryTotalRow.values = [
              `Total (Category): ${categoryName}`,
              "",
              "",
              "",
              "",
              "",
              "",
              excelDecimal(categoryTotals.local),
              excelDecimal(categoryTotals.sek),
              excelDecimal(categoryTotals.gbp),
              excelDecimal(categoryTotals.eur),
            ];

            styleExcelTotalRow(categoryTotalRow, excelColors.paleYellow);

            for (let column = 8; column <= 11; column += 1) {
              categoryTotalRow.getCell(column).numFmt = "#,##0.000";
            }

            typeTotals.local = addDecimals(typeTotals.local, categoryTotals.local);
            typeTotals.sek = addDecimals(typeTotals.sek, categoryTotals.sek);
            typeTotals.gbp = addDecimals(typeTotals.gbp, categoryTotals.gbp);
            typeTotals.eur = addDecimals(typeTotals.eur, categoryTotals.eur);

            grandTotals.local = addDecimals(grandTotals.local, categoryTotals.local);
            grandTotals.sek = addDecimals(grandTotals.sek, categoryTotals.sek);
            grandTotals.gbp = addDecimals(grandTotals.gbp, categoryTotals.gbp);
            grandTotals.eur = addDecimals(grandTotals.eur, categoryTotals.eur);

            currentRow += 2;
          });

          const typeTotalRow = worksheet.getRow(currentRow);

          typeTotalRow.values = [
            `Total (Type): ${typeName}`,
            "",
            "",
            "",
            "",
            "",
            "",
            excelDecimal(typeTotals.local),
            excelDecimal(typeTotals.sek),
            excelDecimal(typeTotals.gbp),
            excelDecimal(typeTotals.eur),
          ];

          styleExcelTotalRow(typeTotalRow, excelColors.paleGreen);

          for (let column = 8; column <= 11; column += 1) {
            typeTotalRow.getCell(column).numFmt = "#,##0.000";
          }

          currentRow += 2;
        });

        const grandTotalRow = worksheet.getRow(currentRow);

        grandTotalRow.values = [
          "Grand Total",
          "",
          "",
          "",
          "",
          "",
          "",
          excelDecimal(grandTotals.local),
          excelDecimal(grandTotals.sek),
          excelDecimal(grandTotals.gbp),
          excelDecimal(grandTotals.eur),
        ];

        styleExcelTotalRow(grandTotalRow, excelColors.mediumBlue);

        grandTotalRow.eachCell((cell) => {
          cell.font = {
            bold: true,
            color: { argb: excelColors.white },
          };
        });

        for (let column = 8; column <= 11; column += 1) {
          grandTotalRow.getCell(column).numFmt = "#,##0.000";
        }
      }

      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const downloadUrl = URL.createObjectURL(blob);
      const downloadLink = document.createElement("a");

      /*
       * Keep the downloaded file name intentionally short.
       *
       * Example:
       * Budget_12_Emergency_Food_Assistance.xlsx
       *
       * The budget ID is always included. The description is optional and is
       * shortened to 40 characters so a long description cannot create an
       * excessively long Windows file path.
       */
      const shortBudgetDescription = sanitizeExcelFilename(
        budget.budgetDescription || "",
        40,
      );

      const filenameParts = [
        `Budget_${budget.id}`,
        shortBudgetDescription !== "budget" ? shortBudgetDescription : "",
      ].filter(Boolean);

      downloadLink.href = downloadUrl;
      downloadLink.download = `${filenameParts.join("_")}.xlsx`;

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
      console.error("Failed to export budget:", error);
      setFormError(
        error?.message || "Failed to export the selected budget to Excel.",
      );
    } finally {
      setExportingBudget(false);
    }
  };

  const handleRecalculate = async () => {
    if (!canEditBudget || loading || childEditing || hasUnsavedChanges) return;
    setLoading(true); setFormError(""); setFieldErrors({}); setRecalculationMessage("");
    try {
      const headers = { Authorization: `Bearer ${localStorage.getItem("authToken")}`, "Content-Type": "application/json" };
      const response = await fetch(`${BASE_URL}/api/budgets/${budget.id}/recalculate`, {
        method: "POST", headers, body: JSON.stringify({ normalizeMissingInputs: hasRole("ADMIN") && normalizeMissingInputs }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setFieldErrors(data?.fieldErrors || {});
        throw new Error([formatApiError(data, "Recalculation failed. No changes were saved."), ...Object.entries(data?.fieldErrors || {}).map(([field, message]) => `${field}: ${message}`)].join("\n"));
      }
      const result = await response.json();
      triggerRefreshCostDetails(); setHistoryRefreshKey((value) => value + 1);
      const fresh = await fetch(`${BASE_URL}/api/budgets/${budget.id}`, { headers });
      if (!fresh.ok) throw new Error("Recalculation succeeded, but the budget could not be refreshed. Reload before editing.");
      const updated = await fresh.json();
      setBudget(updated); setSavedBudget(updated); onUpdate?.(updated);
      setExchangeRates(await fetchExchangeRates(localStorage.getItem("authToken")));
      setRecalculationMessage(`Recalculated ${result.examinedCostDetails} cost details; ${result.updatedCostDetails} updated, ${result.normalizedCostDetails} normalized.`);
    } catch (error) { setFormError(error.message); }
    finally { setLoading(false); }
  };

  // 💾 Save/Update Budget
  const handleSave = async (currencyMode, automatic = false) => {
    if (!canEditBudget || saveLock.current || loading || childEditing || submitting || reviewAction) return;
    if (!hasUnsavedChanges && currencyMode !== "KEEP_VALUES") { if (!automatic) notifySuccess("All budget details are already saved."); return; }
    const currencyChanged = String(savedBudget.localCurrencyId) !== String(budget.localCurrencyId);
    if (currencyChanged && currencyMode !== "KEEP_VALUES") { setCurrencyOpen(true); return; }
    saveLock.current = true;
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");

      // ❗ Frontend validation
      const newFieldErrors = {};
      const nameError = budgetNameError(budget.budgetName);
      if (nameError) newFieldErrors.budgetName = nameError;

      if (
        budget.totalAmount === "" ||
        budget.totalAmount == null ||
        budgetLimitError(budget.totalAmount)
      ) {
        newFieldErrors.totalAmount = "Budget limit must be positive, within storage capacity and have at most three meaningful decimal places.";
      }

      if (!budget.localCurrencyId) {
        newFieldErrors.localCurrencyId = "Local currency is required.";
      }

      const validLocalToGbpIds = new Set(
        localToGbpRates.map((r) => Number(r.id)),
      );
      const validLocalToSekIds = new Set(
        localToSekRates.map((r) => Number(r.id)),
      );
      const validLocalToEurIds = new Set(
        localToEurRates.map((r) => Number(r.id)),
      );

      const localToGbpIdNum =
        budget.localExchangeRateToGbpId == null ||
        budget.localExchangeRateToGbpId === ""
          ? null
          : Number(budget.localExchangeRateToGbpId);

      const sekRateIdNum =
        budget.reportingExchangeRateSekId == null ||
        budget.reportingExchangeRateSekId === ""
          ? null
          : Number(budget.reportingExchangeRateSekId);

      const eurRateIdNum =
        budget.reportingExchangeRateEurId == null ||
        budget.reportingExchangeRateEurId === ""
          ? null
          : Number(budget.reportingExchangeRateEurId);

      if (!localToGbpIdNum || !validLocalToGbpIds.has(localToGbpIdNum)) {
        newFieldErrors.localExchangeRateToGbpId =
          "Local → GBP exchange rate is required for the selected local currency.";
      }

      if (!sekRateIdNum || !validLocalToSekIds.has(sekRateIdNum)) {
        newFieldErrors.reportingExchangeRateSekId =
          "Reporting exchange rate is required for the selected local currency.";
      }

      if (!eurRateIdNum || !validLocalToEurIds.has(eurRateIdNum)) {
        newFieldErrors.reportingExchangeRateEurId =
          "EUR exchange rate is required for the selected local currency.";
      }

      if (Object.keys(newFieldErrors).length > 0) {
        setFieldErrors(newFieldErrors);
        setFormError("Please correct the highlighted fields and try again.");
        return;
      }

      setFormError("");
      setFieldErrors({});

      const payload = {
        id: budget.id,
        projectId: budget.projectId,
        budgetName: normalizeBudgetName(budget.budgetName),
        budgetDescription: budget.budgetDescription ?? "",
        budgetPreparationDate: budget.budgetPreparationDate ?? null,
        ...(currencyChanged ? { confirmedLocalCurrencyId: Number(budget.localCurrencyId) } : {}),
        totalAmount:
          budget.totalAmount === "" || budget.totalAmount == null
            ? null
            : String(budget.totalAmount),

        localCurrencyId:
          budget.localCurrencyId === "" || budget.localCurrencyId == null
            ? null
            : Number(budget.localCurrencyId),

        reportingCurrencySekId:
          budget.reportingCurrencySekId === "" ||
          budget.reportingCurrencySekId == null
            ? null
            : Number(budget.reportingCurrencySekId),

        reportingCurrencyEurId:
          budget.reportingCurrencyEurId === "" ||
          budget.reportingCurrencyEurId == null
            ? null
            : Number(budget.reportingCurrencyEurId),

        localCurrencyToGbpId: budget.localCurrencyToGbpId || gbpCurrencyId,
        localExchangeRateToGbpId: localToGbpIdNum,
        reportingExchangeRateSekId: sekRateIdNum,
        reportingExchangeRateEurId: eurRateIdNum,
      };

      const check = await fetch(`${BASE_URL}/api/budgets/${budget.id}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      if (!check.ok) throw new Error("Could not check the current budget. Your edits are retained.");
      const fresh = await check.json();
      const editableFields = ["budgetName", "budgetDescription", "budgetPreparationDate", "totalAmount", "localCurrencyId", "reportingCurrencySekId", "reportingCurrencyEurId", "localExchangeRateToGbpId", "reportingExchangeRateSekId", "reportingExchangeRateEurId"];
      const comparable = (record, key) => key === "totalAmount" && record[key] != null ? addDecimals(record[key], "0") : String(record[key] ?? "");
      if (fresh.id !== budget.id || !["DRAFT", "RETURNED"].includes(fresh.lifecycleStatus || "DRAFT") || editableFields.some(key => comparable(fresh, key) !== comparable(savedBudget, key))) {
        conflictBudget.current = fresh.id === budget.id ? fresh : null;
        throw new Error("The saved budget changed elsewhere. Your edits are retained. Copy them before discarding header edits to review the latest budget.");
      }
      const response = await fetch(`${BASE_URL}/api/budgets/${budget.id}`, {
        method: "PUT", silentSuccess: true,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let data = null;
        const text = await response.text().catch(() => "");

        try {
          data = text ? JSON.parse(text) : null;
        } catch (parseErr) {
          console.warn("Failed to parse budget error JSON:", parseErr);
        }

        if (data) {
          if (data.fieldErrors) setFieldErrors(data.fieldErrors);
          setFormError(
            [formatApiError(data, "There was a problem updating the budget."), ...Object.entries(data.fieldErrors || {}).map(([field, message]) => `${field}: ${message}`)].join("\n"),
          );
        } else {
          setFormError("There was a problem updating the budget.");
        }
        return;
      }

      const updated = await response.json();
      if (updated.id !== budget.id) throw new Error("The saved budget could not be confirmed.");
      notifySuccess("Budget details saved.");
      setBudget(updated);
      setSavedBudget(updated);
      setHistoryRefreshKey((value) => value + 1);
      setHasUnsavedChanges(false);
      onUpdate?.(updated);

      triggerRefreshCostDetails();
      const freshRates = await fetchExchangeRates(token);
      setExchangeRates(Array.isArray(freshRates) ? freshRates : []);

      setFormError("");
      setFieldErrors({});
      // Successful mutations are announced by the shared notification banner.
    } catch (error) {
      console.error("Error updating budget:", error);
      setFormError(error.message || "Unexpected error while saving budget. Your edits are retained.");
    } finally {
      saveLock.current = false;
      setLoading(false);
    }
  };

  const handleSubmitBudget = async () => {
    if (!canSubmitBudget || submitting) return;

    try {
      setSubmitting(true);
      setFormError("");
      const token = localStorage.getItem("authToken");
      const response = await fetch(
        `${BASE_URL}/api/budgets/${budget.id}/submit`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      const raw = await response.text().catch(() => "");
      let data = null;
      try {
        data = raw ? JSON.parse(raw) : null;
      } catch (parseError) {
        console.warn("Failed to parse budget submit response:", parseError);
      }

      if (!response.ok) {
        setFormError(
          formatApiError(data, "There was a problem submitting the budget."),
        );
        return;
      }

      if (!data) {
        setFormError("The budget was submitted but no updated budget was returned.");
        return;
      }

      setBudget(data);
      setSavedBudget(data);
      onUpdate?.(data);
      setFieldErrors({});
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error("Error submitting budget:", error);
      setFormError("Unexpected error while submitting the budget.");
    } finally {
      setSubmitting(false);
    }
  };

  const [approvalTarget, setApprovalTarget] = useState(null);

  const handleReviewTransition = async (action) => {
    if (!canReviewBudget || reviewAction) return;
    if (action === "approve") { setApprovalTarget(budget.id); return; }
    const actionInProgress = action === "approve" ? "approving" : "returning";

    try {
      setReviewAction(action);
      setFormError("");
      const token = localStorage.getItem("authToken");
      const response = await fetch(
        `${BASE_URL}/api/budgets/${budget.id}/${action}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      const raw = await response.text().catch(() => "");
      let data = null;
      try {
        data = raw ? JSON.parse(raw) : null;
      } catch (parseError) {
        console.warn(`Failed to parse budget ${action} response:`, parseError);
      }

      if (!response.ok) {
        setFormError(
          formatApiError(
            data,
            `There was a problem ${actionInProgress} the budget.`,
          ),
        );
        return;
      }

      if (!data) {
        setFormError(
          `The budget was ${action === "approve" ? "approved" : "returned"}, but no updated budget was returned.`,
        );
        return;
      }

      setBudget(data);
      setSavedBudget(data);
      setHasUnsavedChanges(false);
      setFieldErrors({});
      onUpdate?.(data);
    } catch (error) {
      console.error(`Error ${actionInProgress} budget:`, error);
      setFormError(
        `Unexpected error while ${actionInProgress} the budget.`,
      );
    } finally {
      setReviewAction("");
    }
  };

  // 🗑️ Delete Budget
  const handleDelete = async () => {
    if (!canDeleteBudget) return;
    if (!window.confirm("Are you sure you want to delete this budget?")) return;

    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");

      const response = await fetch(`${BASE_URL}/api/budgets/${budget.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        throw new Error(await readApiError(response, "Failed to delete budget."));
      }

      // Successful mutations are announced by the shared notification banner.
      onDelete?.(budget.id);
      setBudget({});
    } catch (error) {
      console.error("Error deleting budget:", error);
      setFormError(error.message || "Error deleting budget.");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    const numericFields = [
      "localCurrencyId",
      "localExchangeRateToGbpId",
      "reportingCurrencySekId",
      "reportingCurrencyEurId",
      "reportingExchangeRateSekId",
      "reportingExchangeRateEurId",
    ];

    const castValue = numericFields.includes(name)
      ? value === ""
        ? ""
        : Number(value)
      : value;

    if (name === "localCurrencyId") {
      setHasUnsavedChanges(true);
      setBudget((prev) => ({
        ...prev,
        localCurrencyId: castValue,
        localExchangeRateToGbpId: "",
        reportingExchangeRateSekId: "",
        reportingExchangeRateEurId: "",
      }));

      setFieldErrors((prev) => ({
        ...prev,
        localExchangeRateToGbpId: undefined,
        reportingExchangeRateSekId: undefined,
        reportingExchangeRateEurId: undefined,
      }));
      return;
    }

    setBudget((prev) => ({ ...prev, [name]: castValue }));
    setHasUnsavedChanges(true);
  };

  const { dateFocused, dateEvents } = useDateEditing();
  saveLatest.current = () => handleSave(undefined, true);
  useEffect(() => {
    if (dateFocused || !hasUnsavedChanges || !canEditBudget || loading || childEditing || submitting || reviewAction || currencyOpen || formError || String(savedBudget.localCurrencyId) !== String(budget.localCurrencyId)) return;
    const timer = setTimeout(() => saveLatest.current(), 900);
    return () => clearTimeout(timer);
  }, [dateFocused, budget, hasUnsavedChanges, canEditBudget, loading, childEditing, submitting, reviewAction, currencyOpen, formError, savedBudget.localCurrencyId]);
  useEffect(() => {
    if (!hasUnsavedChanges && !loading && !childEditing && !submitting && !reviewAction && !currencyOpen) {
      setBudget(initialBudget); setSavedBudget(initialBudget);
    }
  }, [initialBudget]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasBudget = Boolean(budget?.id);

  return (
    <RecordCard as="div" variant="detail" className={styles.budgetContainer} data-expand-record="" viewing={hasBudget} type="budget" label={hasBudget ? "Budget" : null}>

      {approvalTarget && <ApprovalDialog key={approvalTarget} endpoint={`/api/budgets/${approvalTarget}`}
        recordLabel={namedReference("budget", approvalTarget, budget?.budgetName)} onCancel={() => setApprovalTarget(null)}
        onRefresh={record => { setBudget(record); setSavedBudget(record); setHistoryRefreshKey(value => value + 1); onUpdate?.(record); }}
        onSuccess={record => { setBudget(record); setSavedBudget(record); setHistoryRefreshKey(value => value + 1); onUpdate?.(record); setApprovalTarget(null); }} />}

      {!hasBudget && (
        <div className={styles.emptyState}>
          <FiAlertCircle />
          <div>
            <h3 style={{ margin: 0 }}>No budget selected</h3>
            <p style={{ margin: 0, color: "#666" }}>
              Create a budget to manage currencies and exchange rates.
            </p>
          </div>
        </div>
      )}

      {hasBudget && (
        <div className={styles.formContainer}>
          <div className={styles.pageHeader}>
            <div className={styles.pageHeaderText}>
              <h3 className={styles.pageTitle}><RecordIcon type="budget" />Budget Details</h3>
              <p className={styles.pageSubtitle}>
                Draft details save after a short pause. Submission, approval and currency conversion remain manual actions.
              </p>
            </div>
            <div className={styles.reviewSummary}>
              <FinancialReviewAttribution entityType="BUDGET" entityId={budget.id} status={lifecycleStatus} refreshKey={historyRefreshKey} />
              <div
                className={`${styles.statusBadge} ${styles[`status${lifecycleStatus}`] || ""}`}
                aria-label={`Budget status: ${lifecycleLabel}`}
              >
                {lifecycleLabel}
              </div>
            </div>
          </div>

          <InlineStatus tone={loading || hasUnsavedChanges ? "pending" : "success"}>{loading ? "Saving or updating budget…" : hasUnsavedChanges ? "Changes waiting to save…" : "Saved"}</InlineStatus>
          {formError && (
            <ErrorBanner message={formError} onDismiss={() => setFormError("")} />
          )}

          {loading && !budget.id ? (
            <div className={styles.skeletonWrap}>
              <div className={styles.skeletonLine} />
              <div className={styles.skeletonLine} />
              <div className={styles.skeletonLineShort} />
            </div>
          ) : (
            <>
              <fieldset
                onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget) && !formError && String(savedBudget.localCurrencyId) === String(budget.localCurrencyId)) saveLatest.current(); }}
                disabled={!canEditBudget || loading}
                style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
              >
              <div className={styles.grid}>
                {/* Left card */}
                <div data-mobile-tile="Summary" className={styles.card}>
                  <RecordHeader as="div" className={styles.cardHeader}>
                    <div className={styles.cardTitle}>Summary</div>
                    <div className={styles.cardMeta}>Description & totals</div>
                  </RecordHeader>
<GuidanceNote data-tile-description="">Review the budget’s description, dates and planning details before working on its costs.</GuidanceNote>

                  <div className={styles.formGroup}>
                <label htmlFor={`budget-name-${budget.id || budget.selectedId || "new"}`}>Budget name</label>
                <input id={`budget-name-${budget.id || budget.selectedId || "new"}`} name="budgetName" value={budget.budgetName || ""} onChange={handleChange} className={inputClass("budgetName")} required aria-invalid={Boolean(getFieldError("budgetName"))} aria-describedby={`budget-name-error-${budget.id || budget.selectedId || "new"}`} placeholder="e.g. Water supply 2026" />
                <span id={`budget-name-error-${budget.id || budget.selectedId || "new"}`} className={styles.fieldError}>{getFieldError("budgetName")}</span>
              </div>

              <div className={styles.formGroup}>
                    <label>Description:</label>
                    <textarea
                      name="budgetDescription"
                      className={styles.textareaInput}
                      value={budget.budgetDescription || ""}
                      onChange={handleChange}
                      placeholder="Write a short note about this budget..."
                    />
                  </div>

                  <div className={styles.row2}>
                    <div className={styles.formGroup}>
                      <label>Preparation Date:</label>
                      <input
                        {...dateEvents}
                        type="datetime-local"
                        name="budgetPreparationDate"
                        className={styles.textInput}
                        value={formatDate(budget.budgetPreparationDate)}
                        onChange={handleChange}
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label>Budget limit (local currency):</label>
                      <input
                        type="number"
                        name="totalAmount" min="0.001" step="any"
                        className={inputClass("totalAmount")}
                        value={budget.totalAmount || ""}
                        onChange={handleChange}
                      />
                      {getFieldError("totalAmount") && (
                        <div className={styles.fieldError}>
                          {getFieldError("totalAmount")}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right card */}
                <div data-mobile-tile="Currencies & rates" className={styles.card}>
                  <RecordHeader as="div" className={styles.cardHeader}>
                    <div className={styles.cardTitle}>Currencies & rates</div>
                    <div className={styles.cardMeta}>Local + reporting</div>
                  </RecordHeader>
<GuidanceNote data-tile-description="">Choose the currencies and exchange-rate basis used for this budget’s amounts.</GuidanceNote>

                  <div className={styles.row2}>
                    <div className={styles.formGroup}>
                      <label>Local Currency:</label>
                      <SearchableSelect
                        name="localCurrencyId"
                        className={inputClass("localCurrencyId")}
                        value={budget.localCurrencyId || ""}
                        onChange={handleChange}
                      >
                        <option value="">Select currency</option>
                        {currencies.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </SearchableSelect>
                      {getFieldError("localCurrencyId") && (
                        <div className={styles.fieldError}>
                          {getFieldError("localCurrencyId")}
                        </div>
                      )}
                    </div>

                    <div className={styles.formGroup}>
                      <label>Local → GBP Rate:</label>
                      <SearchableSelect
                        name="localExchangeRateToGbpId"
                        className={inputClass("localExchangeRateToGbpId")}
                        value={budget.localExchangeRateToGbpId || ""}
                        onChange={handleChange}
                      >
                        <option value="">Select rate</option>
                        {localToGbpRates.map((r) => (
                          <option key={r.id} value={r.id}>
                            {formatRateLabel(r)}
                          </option>
                        ))}
                      </SearchableSelect>
                      {getFieldError("localExchangeRateToGbpId") && (
                        <div className={styles.fieldError}>
                          {getFieldError("localExchangeRateToGbpId")}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className={styles.row2}>
                    <div className={styles.formGroup}>
                      <label>Reporting currency:</label>
                      <input
                        type="text"
                        className={styles.textInput}
                        value={sekName}
                        readOnly
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label>Reporting exchange rate (Local → {sekName}):</label>
                      <SearchableSelect
                        name="reportingExchangeRateSekId"
                        className={inputClass("reportingExchangeRateSekId")}
                        value={budget.reportingExchangeRateSekId || ""}
                        onChange={handleChange}
                      >
                        <option value="">Select rate</option>
                        {localToSekRates.map((r) => (
                          <option key={r.id} value={r.id}>
                            {formatRateLabel(r)}
                          </option>
                        ))}
                      </SearchableSelect>
                      {getFieldError("reportingExchangeRateSekId") && (
                        <div className={styles.fieldError}>
                          {getFieldError("reportingExchangeRateSekId")}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className={styles.row2}>
                    <div className={styles.formGroup}>
                      <label>Reporting currency (EUR):</label>
                      <input
                        type="text"
                        className={styles.textInput}
                        value={eurName}
                        readOnly
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label>EUR Exchange Rate (Local → EUR):</label>
                      <SearchableSelect
                        name="reportingExchangeRateEurId"
                        className={inputClass("reportingExchangeRateEurId")}
                        value={budget.reportingExchangeRateEurId || ""}
                        onChange={handleChange}
                      >
                        <option value="">Select rate</option>
                        {localToEurRates.map((r) => (
                          <option key={r.id} value={r.id}>
                            {formatRateLabel(r)}
                          </option>
                        ))}
                      </SearchableSelect>
                      {getFieldError("reportingExchangeRateEurId") && (
                        <div className={styles.fieldError}>
                          {getFieldError("reportingExchangeRateEurId")}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              </fieldset>

              <RecordCardActions as="div" placement="section" className={styles.bottomActions}>
                <ActionButton editorBlocked={Boolean(childEditing)}
                  type="button"
                  onClick={handleExportBudget}
                  className={styles.exportButton}
                  disabled={loading || exportingBudget || childEditing || hasUnsavedChanges}
                >
                  <FiDownload />
                  {exportingBudget ? "Exporting..." : "Export to Excel"}
                </ActionButton>

                {canEditBudget && <ActionButton editorBlocked={Boolean(childEditing)}
                  type="button"
                  onClick={handleSave}
                  className={styles.saveButton}
                  disabled={loading || exportingBudget || childEditing}
                >
                  <FiSave />
                  {loading ? "Saving changes…" : "Save changes"}
                </ActionButton>}
                {canSubmitBudget && <ActionButton editorBlocked={Boolean(childEditing)}
                  type="button"
                  onClick={handleSubmitBudget}
                  className={styles.submitButton}
                  disabled={
                    loading ||
                    exportingBudget ||
                    submitting ||
                    hasUnsavedChanges || childEditing
                  }
                  title={
                    hasUnsavedChanges
                      ? "Save budget changes before submitting"
                      : "Submit this budget for approval"
                  }
                >
                  <FiSend />
                  {submitting ? "Submitting..." : "Submit for approval"}
                </ActionButton>}
                {canReviewBudget && <ActionButton
                  type="button"
                  onClick={() => handleReviewTransition("approve")}
                  className={styles.approveButton}
                  disabled={loading || exportingBudget || Boolean(reviewAction)}
                >
                  <FiCheck />
                  {reviewAction === "approve" ? "Approving..." : "Review budget approval"}
                </ActionButton>}
                {canReviewBudget && <ActionButton
                  type="button"
                  onClick={() => setReturnOpen(true)}
                  className={styles.returnButton}
                  disabled={loading || exportingBudget || Boolean(reviewAction)}
                >
                  <FiCornerUpLeft />
                  {reviewAction === "return" ? "Returning..." : "Return budget"}
                </ActionButton>}
                {canDeleteBudget && <ActionButton editorBlocked={Boolean(childEditing)}
                  type="button"
                  onClick={handleDelete}
                  className={styles.deleteButton}
                  disabled={loading || exportingBudget || childEditing}
                >
                  <FiTrash2 />
                  Delete budget
                </ActionButton>}
              </RecordCardActions>
            </>
          )}
        </div>
      )}

      {canEditBudget && <RecordCardActions as="div" placement="section" className={styles.bottomActions}>{hasRole("ADMIN") && <label><input type="checkbox" checked={normalizeMissingInputs} disabled={loading} onChange={(event) => setNormalizeMissingInputs(event.target.checked)} /> Fill missing calculation inputs (units 1, periods 1, price 0, allocation 100%)</label>}
{recalculationMessage && <p role="status">{recalculationMessage}</p>}
<ActionButton editorBlocked={Boolean(childEditing)} type="button" className={styles.saveButton} disabled={Boolean(savedBudget.revisionFamilyId) || loading || childEditing || submitting || Boolean(reviewAction)} title={savedBudget.revisionFamilyId ? "Revision families retain their local currency" : undefined} onClick={() => setCurrencyOpen(true)}>Change budget currency</ActionButton>
<ActionButton editorBlocked={Boolean(childEditing)} type="button" className={styles.saveButton} onClick={handleRecalculate} disabled={loading || childEditing || hasUnsavedChanges} title="Save or cancel edits first. Uses persisted inputs and current selected rates.">Recalculate saved costs</ActionButton></RecordCardActions>}
      {hasUnsavedChanges && <ActionButton type="button" className={styles.saveButton} disabled={loading || submitting || Boolean(reviewAction)} onClick={() => { setBudget(conflictBudget.current || savedBudget); setSavedBudget(conflictBudget.current || savedBudget); conflictBudget.current = null; setHasUnsavedChanges(false); setFieldErrors({}); setFormError(""); }}>Discard header edits</ActionButton>}
      {currencyOpen && canEditBudget && <BudgetCurrencyDialog key={`currency-${savedBudget.id}`} budget={savedBudget} currencies={currencies} rates={exchangeRates}
        initialTargetId={budget.localCurrencyId} dirty={hasUnsavedChanges}
        keepReady={String(savedBudget.localCurrencyId) !== String(budget.localCurrencyId)}
        onDiscard={() => { setBudget(conflictBudget.current || savedBudget); setSavedBudget(conflictBudget.current || savedBudget); conflictBudget.current = null; setHasUnsavedChanges(false); setFieldErrors({}); setFormError(""); }}
        onKeep={() => { setCurrencyOpen(false); handleSave("KEEP_VALUES"); }} onClose={() => setCurrencyOpen(false)}
        onUpdated={(updated) => {
          setBudget(updated); setSavedBudget(updated); setHasUnsavedChanges(false); setFieldErrors({}); setFormError("");
          setHistoryRefreshKey((value) => value + 1); triggerRefreshCostDetails(); onUpdate?.(updated);
          fetchExchangeRates(localStorage.getItem("authToken")).then((fresh) => setExchangeRates(Array.isArray(fresh) ? fresh : [])).catch(() => setExchangeRates([]));
        }} />}
      {savedBudget.revisionFamilyId && <p>Revision {savedBudget.revisionNumber} · Family #{savedBudget.revisionFamilyId} · {budgetFinancialRole(savedBudget)}</p>}
      {savedBudget.revisionFamilyId && <p role="note">{financialReferenceEligible(savedBudget) ? "Existing financial references remain valid. New funding follows the executable revision and shared family ceilings." : "Planning-only revision · Select it as the current plan and activate financial execution before using it for new funding."}</p>}
      <FinancialTimeline>
        <BudgetPlanning timeline key={`planning-${savedBudget.id}`} budget={savedBudget} refreshKey={historyRefreshKey} disabled={hasUnsavedChanges || childEditing || loading || submitting || Boolean(reviewAction)} onUpdated={(updated) => { setBudget(updated); setSavedBudget(updated); setHasUnsavedChanges(false); setHistoryRefreshKey((value) => value + 1); onUpdate?.(updated); }} />
        <FinancialStep number={2} title="Revisions & donor decisions"
          summary={savedBudget.revisionFamilyId ? "Revision " + savedBudget.revisionNumber : "Standalone budget"}
          description="Prepare a revised plan, record donor decisions and check which plan governs spending.">
          <RevisionPanel budget={savedBudget} disabled={hasUnsavedChanges || childEditing || loading || submitting || Boolean(reviewAction)} onChanged={(result) => { const updated = result.members.find(member => member.id === savedBudget.id); if (updated) { setBudget(updated); setSavedBudget(updated); } setHistoryRefreshKey(n => n + 1); onRevisionsChanged?.(result); }} />
        </FinancialStep>
        <FinancialStep number={3} title="Supporting evidence and history" summary="Budget records"
          description="Review documents, approval decisions and changes to this budget.">
          <FinancialDocuments recordName={budget.budgetName} entityType="BUDGET" entityId={savedBudget.id} lifecycleStatus={lifecycleStatus} refreshKey={historyRefreshKey} editingLocked={hasUnsavedChanges || loading || submitting || Boolean(reviewAction)} />
          <RecordHistory recordName={budget.budgetName} entityType="BUDGET" entityId={budget.id} lifecycleStatus={lifecycleStatus} refreshKey={historyRefreshKey} />
        </FinancialStep>
      </FinancialTimeline>
      {returnOpen && canReviewBudget && <ReturnReasonDialog key={budget.id}
        endpoint={`/api/budgets/${budget.id}/return`} recordLabel={namedReference("budget", budget.id, budget?.budgetName)}
        onCancel={() => setReturnOpen(false)} onSuccess={(updated) => {
          setBudget(updated); setSavedBudget(updated); setHasUnsavedChanges(false); setFieldErrors({}); setFormError("");
          setReturnOpen(false); onUpdate?.(updated);
        }} />}
      {budget?.id && (
        <div data-mobile-tile="Cost details" className={styles.card}>
          <RecordHeader as="div" className={styles.cardHeader}>
            <div className={styles.cardTitle}>Cost details</div>
            <div className={styles.cardMeta}>Breakdown</div>
          </RecordHeader>
<GuidanceNote data-tile-description="">Break the budget into cost items and inspect their amounts and allocations.</GuidanceNote>

          <CostDetails
            onMutationSuccess={refreshChildHistory}
            budgetId={budget.id}
            refreshTrigger={refreshCostDetailsTrigger}
            budget={savedBudget}
            onEditingChange={setChildEditing}
            disabled={loading}
            externalFieldErrors={fieldErrors}
            exchangeRates={exchangeRates}
          />
        </div>
      )}
    </RecordCard>
  );
};

export default Budget;
