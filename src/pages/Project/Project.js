import DocumentLabel from "../../components/DocumentLabel/DocumentLabel";
import GuidanceNote from "../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../components/ActionButton/ActionButton";
import RecordIcon from "../../components/RecordIcon/RecordIcon";
import useArchivedProject from "../../hooks/useArchivedProject";
import SearchableSelect from "../../components/SearchableSelect/SearchableSelect";
import { supportsGeography, geographyExport } from "../../utils/projectGeography";
import useProjectAutosave, { validateProjectDates, withProjectSave } from "../../utils/useProjectAutosave";
import AutosaveStatus from "../../components/ProjectClassification/AutosaveStatus";
import ProjectClassification from "../../components/ProjectClassification/ProjectClassification";
import { supportsClassification, classificationFields, classificationValues } from "../../utils/projectClassification";
import { projectApprovalLabel } from "../../utils/projectApproval";
import ProjectCloseout from "../../components/ProjectCloseout/ProjectCloseout";
import { appFetch as fetch } from "../../utils/appFetch";
// Project.jsx
import React, { useEffect, useState, useContext, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import ExcelJS from "exceljs";

import styles from "./Project.module.scss";
import Memos from "../Project/Memos/Memos.jsx";

import { ProjectContext } from "../../context/ProjectContext";
import { getSelectedProjectName } from "../../utils/projectDisplay";
import ProjectSnapshot from "./ProjectSnapshot/ProjectSnapshot";
import { useAuth } from "../../context/AuthContext";

// ✅ Use ImageZoomModal again
import ImageZoomModal from "./ImageZoomModal/ImageZoomModal.jsx";

import {
  FiTrash2,
  FiChevronLeft,
  FiChevronRight,
  FiX,
  FiPlus,
  FiUploadCloud,
  FiImage,
  FiDownload,
} from "react-icons/fi";

import { BASE_URL, ASSETS_URL } from "../../config/api";
import ErrorBanner from "../../components/ErrorBanner/ErrorBanner";
import { readApiError } from "../../utils/apiErrors";
import { useUnsavedChange, useUnsavedChanges } from "../../context/UnsavedChangesContext";
const coverImagePath = `${ASSETS_URL}/images/projects/`;

// ✅ caption delimiter (must match backend)
const CAPTION_DELIM = "|||";

const Project = () => {
  const navigate = useNavigate();

  const excelColors = {
    darkBlue: "1F4E78",
    mediumBlue: "5B9BD5",
    lightBlue: "D9EAF7",
    lightGray: "F3F4F6",
    borderGray: "D1D5DB",
    white: "FFFFFF",
    text: "1F2937",
  };

  const safeExcelValue = (value) => {
    if (value == null || value === undefined || value === "") {
      return "Not specified";
    }
    return value;
  };

  const formatExcelDate = (value) => {
    //checks whether value is falsy.
    if (!value) return "Not specified";

    const date = new Date(value);

    //date.getTime() returns the date as the number of milliseconds since January 1, 1970.
    //valid date example: 1785141000000
    //invalid date example: new Date("hello").getTime() retuns NaN not a number
    //formatExcelDate("Unknown date") returns  Unknown date
    if (Number.isNaN(date.getTime())) {
      return String(value);
    }

    //If the date is valid, it is formatted as a readable string.
    return date.toLocaleString("sv-SE", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Returns a memo date without an unnecessary time component.
  // Memo dates come from an HTML date input and normally have the shape YYYY-MM-DD.
  const formatExcelDateOnly = (value) => {
    if (!value) return "Not specified";

    const normalizedValue = String(value).slice(0, 10);
    const date = new Date(`${normalizedValue}T00:00:00`);

    if (Number.isNaN(date.getTime())) {
      return String(value);
    }

    return date.toLocaleDateString("sv-SE", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  };

  // Memo DTOs have used a few different property names over time.
  // This helper returns the first available memo-text value.
  const getMemoText = (memo = {}) =>
    memo.message ??
    memo.text ??
    memo.content ??
    memo.body ??
    memo.memoText ??
    "";

  const sanitizeExcelFilename = (value) => {
    const cleaned = String(value || "project")
      .trim()
      //character class: [<>:"/\\|?*]
      .replace(/[<>:"/\\|?*\s]+/g, "_")
      .replace(/^_+|_+$/g, "");

    return cleaned || "project";
  };

  //cell is an object provided by ExcelJS. It represents one Excel cell.
  /*
  we are doing this: 
      const fontSettings = {
      bold: true,
      size: 18,
      color: {
        argb: excelColors.white,
      },
    };

    cell.font = fontSettings;
  */
  //receives one ExcelJS cell object: cell
  /*
  Example:
  const titleCell = worksheet.getCell("A1");
  applyTitleStyle(titleCell);


  How the title will look

The title cell will look approximately like this:

┌────────────────────────────────────────┐
│ PROJECT REPORT                         │
└────────────────────────────────────────┘

  With:

  dark-blue background;
  white text;
  bold font;
  18-point font;
  left alignment;
  vertical centering.
  */
  const applyTitleStyle = (cell) => {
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

  /*
  How the section heading will look

Approximately:

  ┌────────────────────────────────────────┐
  │ Project Information                    │
  └────────────────────────────────────────┘

  With:

  medium-blue background;
  white bold text;
  12-point font;
  left alignment;
  vertical centering.
  */
  const applySectionStyle = (cell) => {
    cell.font = {
      bold: true,
      size: 12,
      color: { argb: excelColors.white },
    };

    //sets the background fill of the cell.
    //fill should be one solid color rather than stripes, dots, gradients, or another pattern
    //fgColor means foreground color.
    //With a solid pattern, this is effectively the cell background color.
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: excelColors.mediumBlue },
    };

    //This controls how the text is positioned inside the cell.
    cell.alignment = {
      vertical: "middle",
      horizontal: "left",
    };
  };

  //This creates a helper that styles an entire Excel row rather than one cell.
  /*
    const headerRow = worksheet.addRow([
    "Name",
    "Status",
    "Amount",
    "Created",
  ]);

  applyTableHeaderStyle(headerRow);

  Each header cell gets a solid dark-blue background.

  So the entire header row appears as one dark-blue band.

  How the table header will look

Approximately:

  ┌──────────────┬──────────────┬──────────────┐
  │ Name         │ Status       │ Amount       │
  └──────────────┴──────────────┴──────────────┘

  With:

  dark-blue background;
  white bold text;
  left alignment;
  vertical centering;
  wrapped long headings;
  thin gray borders around every cell
  */
  const applyTableHeaderStyle = (row) => {
    //row.eachCell() is an ExcelJS method.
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
    });
  };

  const applyDataRowStyle = (row, index) => {
    row.eachCell((cell) => {
      cell.alignment = {
        vertical: "top",
        horizontal: "left",
        wrapText: true,
      };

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

      if (index % 2 === 1) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: excelColors.lightGray },
        };
      }
    });
  };

  //takes in id and returns readable status
  const getProjectStatusLabel = (id) => {
    const status = (projectStatuses || []).find(
      (item) => String(item.id) === String(id),
    );

    return status?.statusName || (id ? `Status ${id}` : "Not specified");
  };

  const getProjectTypeLabel = (id) => {
    const type = (projectTypes || []).find(
      (item) => String(item.id) === String(id),
    );

    return type?.projectTypeName || (id ? `Type ${id}` : "Not specified");
  };

  const getAddressLabel = (id) => {
    const address = (addresses || []).find(
      (item) => String(item.id) === String(id),
    );

    if (!address) {
      return id ? `Address ${id}` : "Not specified";
    }

    const cityLine = [address.postalCode, address.city, address.state]
      //.filter(Boolean) removes empty values such as:  state: ""
      .filter(Boolean)
      .join(" ");

    return [address.street, cityLine, address.country]
      .filter(Boolean)
      .join(", ");
  };

  const getParentProjectLabel = (id) => {
    if (!id) return "Not specified";

    const allProjects = [
      ...(Array.isArray(projects) ? projects : []),
      ...(Array.isArray(availableParentProjects)
        ? availableParentProjects
        : []),
    ];

    const parentProject = allProjects.find(
      (project) => String(project.id) === String(id),
    );

    if (!parentProject) return `Project ${id}`;

    const parentCode = parentProject.projectCode || "";
    const parentName = parentProject.projectName || parentProject.name || "";
    const parentLabel = [parentCode, parentName].filter(Boolean).join(" — ");

    return parentLabel || `Project ${id}`;
  };

  const addWorksheetTitle = (worksheet, title, subtitle, lastColumn) => {
    //lastColumn combines into one large cell, example: A1  B1  C1  D1  E1  F1  G1  H1. From A to H:
    // worksheet.mergeCells("A1:H1");
    //lastColumn = The final column across which the title should stretch.
    /*
           A       B       C       D       E       F       G       H
    ┌───────────────────────────────────────────────────────────────┐
1   │                       Project Report                          │
    ├───────────────────────────────────────────────────────────────┤
2   │ Generated on 31 July 2026                                    │
    ├───────┬───────┬───────┬───────┬───────┬───────┬───────┬───────┤
3   │ A3    │ B3    │ C3    │ D3    │ E3    │ F3    │ G3    │ H3    │
    └───────┴───────┴───────┴───────┴───────┴───────┴───────┴───────┘
    */
    worksheet.mergeCells(`A1:${lastColumn}1`);

    //Because A1:H1 has been merged, the title appears across that entire merged area.
    worksheet.getCell("A1").value = title;

    applyTitleStyle(worksheet.getCell("A1"));

    //getRow(1) retrieves the ExcelJS row object for row 1.
    worksheet.getRow(1).height = 28;

    //same for: A2  B2  C2  D2  E2  F2  G2  H2
    worksheet.mergeCells(`A2:${lastColumn}2`);

    //Because A2:H2 is merged, the value appears across the merged subtitle area.
    worksheet.getCell("A2").value = subtitle;

    worksheet.getCell("A2").font = {
      italic: true,
      color: { argb: "6B7280" },
    };

    worksheet.getCell("A2").alignment = {
      vertical: "middle",
      horizontal: "left",
    };

    /*
    That creates a visual hierarchy:

    Larger row for the main title
    Smaller row for the subtitle
    */
    worksheet.getRow(2).height = 22;
  };

  const handleExportProject = async () => {
    if (!projectDetails?.id) {
      setFormError("Please select a project before exporting.");
      return;
    }

    try {
      setExportingProject(true);
      setFormError("");

      // Fetch the latest saved memos from the backend.
      // Memos.jsx uses the same endpoint and filters the returned data by project.
      const memoResponse = await authFetch(`${BASE_URL}/api/memos/active`, {
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!memoResponse.ok && memoResponse.status !== 204) {
        throw new Error("Failed to load project memos for export.");
      }

      // safeReadJson handles 204 responses and empty response bodies.
      const memoData =
        memoResponse.status === 204 ? [] : await safeReadJson(memoResponse);

      // Normalize the response so the rest of the export always works with an array.
      const allMemos = Array.isArray(memoData)
        ? memoData
        : memoData
          ? [memoData]
          : [];

      // Keep only memos that belong to the currently selected project.
      const projectMemos = allMemos.filter(
        (memo) => String(memo.projectId) === String(projectDetails.id),
      );

      // Sort newest memo first without mutating the original array.
      const sortedProjectMemos = [...projectMemos].sort((a, b) => {
        const dateA = a.memoDate
          ? new Date(`${String(a.memoDate).slice(0, 10)}T00:00:00`)
          : null;

        const dateB = b.memoDate
          ? new Date(`${String(b.memoDate).slice(0, 10)}T00:00:00`)
          : null;

        if (!dateA && !dateB) return 0;
        if (!dateA) return 1;
        if (!dateB) return -1;

        return dateB.getTime() - dateA.getTime();
      });

      // The workbook represents the entire Excel file.
      const workbook = new ExcelJS.Workbook();

      // Workbook metadata.
      workbook.creator = "Relief Projects";
      workbook.lastModifiedBy = "Relief Projects";

      // Sets the workbook's creation date to the current date and time.
      workbook.created = new Date();

      // Sets the workbook's last-modified date to the current date and time.
      workbook.modified = new Date();

      workbook.title = projectDetails.projectName || "Project Export";

      workbook.subject = `Project export: ${projectDetails.projectName || ""}`;

      // =====================================================
      // SHEET 1: COMPLETE PROJECT REPORT
      // =====================================================

      // Adds a worksheet to the workbook. Its Excel tab is named
      // "Complete Project Report".
      //
      // workbook
      // └── reportSheet
      //     └── "Complete Project Report"
      //
      // ExcelJS allows worksheet configuration to be passed as the
      // second argument to addWorksheet().
      const reportSheet = workbook.addWorksheet("Complete Project Report", {
        // The views property controls how the worksheet is displayed
        // when it is opened.
        views: [
          {
            // Frozen rows remain visible while the user scrolls.
            state: "frozen",

            // Freeze the first two rows:
            // Rows 1 and 2 remain visible.
            // Rows 3 onward scroll normally.
            ySplit: 2,
          },
        ],

        properties: {
          // Give worksheet rows a default height of 20.
          defaultRowHeight: 20,
        },

        // Print and page configuration. This controls how the worksheet
        // is laid out when printed or viewed in print-related modes.
        pageSetup: {
          // Portrait is taller than it is wide.
          orientation: "portrait",

          // Enable fit-to-page printing so Excel scales the sheet using
          // the width and height limits below.
          fitToPage: true,

          // Fit all columns onto one printed page horizontally.
          // Width: one page. Height: as many pages as necessary.
          fitToWidth: 1,

          // Allow the worksheet to use as many vertical pages as needed.
          fitToHeight: 0,

          // ExcelJS paper-size code 9 represents A4 paper.
          paperSize: 9,
        },
      });

      /*
       * At this point, reportSheet is a newly created ExcelJS worksheet with:
       * - the name "Complete Project Report";
       * - two frozen rows;
       * - a default row height of 20;
       * - portrait A4 printing;
       * - fit-to-page settings.
       */

      // Each object in this array describes one worksheet column.
      // Because there are four objects, columns A through D are configured.
      reportSheet.columns = [
        // Column A: narrow column. The key is a programmatic identifier
        // that can be used when adding object-based rows.
        { key: "columnA", width: 8 },

        // The second object represents Excel column B.
        { key: "columnB", width: 31 },

        // Column C is the widest of the four columns.
        { key: "columnC", width: 42 },

        // Column D has a medium width.
        { key: "columnD", width: 26 },
      ];

      /*
       * ExcelJS matches object properties to the configured column keys:
       *
       * reportSheet.addRow({
       *   columnA: "1",
       *   columnB: "Project Name",
       *   columnC: projectDetails.projectName,
       *   columnD: "Active",
       * });
       *
       * columnA -> Excel column A
       * columnB -> Excel column B
       * columnC -> Excel column C
       * columnD -> Excel column D
       *
       * Column widths:
       * A: 8, B: 31, C: 42, D: 26
       */

      addWorksheetTitle(
        reportSheet,
        projectDetails.projectName || "Project Report",
        `Project code: ${
          projectDetails.projectCode || "Not specified"
        } | Exported: ${new Date().toLocaleString("sv-SE")}`,
        "D",
      );

      // Start at row 4 because:
      // Row 1: title
      // Row 2: subtitle
      // Row 3: spacing
      // Row 4: first report section
      let currentRow = 4;

      // Adds a full-width section heading at the current row.
      // This inner helper can directly access reportSheet and currentRow
      // from the surrounding handleExportProject function.
      const addReportSection = (sectionName) => {
        reportSheet.mergeCells(`A${currentRow}:D${currentRow}`);

        const cell = reportSheet.getCell(`A${currentRow}`);

        cell.value = sectionName;
        applySectionStyle(cell);

        reportSheet.getRow(currentRow).height = 22;

        // Move the row pointer down so the next item is written
        // to the following row.
        currentRow += 1;
      };

      // Adds one label/value row. Column A contains the label, while
      // columns B through D are merged into one wider value area.
      const addReportField = (label, value) => {
        reportSheet.mergeCells(`B${currentRow}:D${currentRow}`);

        const labelCell = reportSheet.getCell(`A${currentRow}`);

        const valueCell = reportSheet.getCell(`B${currentRow}`);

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

        [labelCell, valueCell].forEach((cell) => {
          cell.alignment = {
            vertical: "top",
            horizontal: "left",
            wrapText: true,
          };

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
        });

        currentRow += 1;
      };

      // Adds a table at the current row, styles its header and data rows,
      // and leaves one blank row after the table.
      const addReportTable = (headers, rows) => {
        const headerRow = reportSheet.getRow(currentRow);

        headers.forEach((header, index) => {
          headerRow.getCell(index + 1).value = header;
        });

        applyTableHeaderStyle(headerRow);
        currentRow += 1;

        rows.forEach((values, index) => {
          const row = reportSheet.getRow(currentRow);

          values.forEach((value, cellIndex) => {
            row.getCell(cellIndex + 1).value = safeExcelValue(value);
          });

          applyDataRowStyle(row, index);
          currentRow += 1;
        });

        currentRow += 1;
      };

      // ------------------------
      // Basic information
      // ------------------------

      addReportSection("Basic Information");

      addReportField("Project ID", projectDetails.id);
      addReportField("Project Code", projectDetails.projectCode);

      addReportField("Reference Number", projectDetails.refProjectNo);

      addReportField("Project Name", projectDetails.projectName);
      if (supportsGeography(projectDetails)) addReportField("Operating countries/territories", geographyExport(projectDetails));
      if (supportsClassification(projectDetails)) classificationFields.forEach(field => addReportField(field.label, projectDetails[field.name] || "Not recorded"));

      addReportField("Funding Source", projectDetails.fundingSource);

      addReportField(
        "Project Status",
        getProjectStatusLabel(projectDetails.projectStatusId),
      );

      addReportField(
        "Project Type",
        getProjectTypeLabel(projectDetails.projectTypeId),
      );

      addReportField(
        "Parent Project",
        getParentProjectLabel(projectDetails.partOfId),
      );

      addReportField("Address", getAddressLabel(projectDetails.addressId));

      addReportField("Project assessment approval", projectApprovalLabel(projectDetails));

      // ------------------------
      // Dates
      // ------------------------

      addReportSection("Project Period");

      addReportField(
        "Project Date",
        formatExcelDate(projectDetails.projectDate),
      );

      addReportField(
        "Project Start",
        formatExcelDate(projectDetails.projectStart),
      );

      addReportField("Project End", formatExcelDate(projectDetails.projectEnd));

      addReportField(
        "Revised Start",
        formatExcelDate(projectDetails.projectStartRev),
      );

      addReportField(
        "Revised End",
        formatExcelDate(projectDetails.projectEndRev),
      );

      addReportField("Period in Months", projectDetails.projectPeriodMonths);

      // ------------------------
      // Costs
      // ------------------------

      addReportSection("Support Costs");

      addReportField(
        "FO Support Cost",
        projectDetails.foSupportCostPercent !== null &&
          projectDetails.foSupportCostPercent !== undefined
          ? `${projectDetails.foSupportCostPercent}%`
          : null,
      );

      addReportField(
        "Own organization Support Cost",
        projectDetails.irwSupportCostPercent !== null &&
          projectDetails.irwSupportCostPercent !== undefined
          ? `${projectDetails.irwSupportCostPercent}%`
          : null,
      );

      // ------------------------
      // Description
      // ------------------------

      addReportSection("Project Description");

      const descriptionRow = currentRow;

      addReportField("Description", projectDetails.projectDescription);

      reportSheet.getRow(descriptionRow).height = 80;

      /*
       * PIN code is deliberately excluded because downloaded
       * spreadsheets can be forwarded or stored outside the system.
       *
       * Uncomment this when you explicitly want it included:
       */
      // addReportField("PIN Code", projectDetails.pinCode);

      // ------------------------
      // Sectors in main report
      // ------------------------

      addReportSection("Sectors");

      const reportSectorRows =
        selectedSectorIds.length > 0
          ? selectedSectorIds.map((sectorId, index) => [
              index + 1,
              getSectorLabel(sectorId),
              sectorId,
              "",
            ])
          : [["", "No sectors assigned", "", ""]];

      addReportTable(["Number", "Sector", "Sector ID", ""], reportSectorRows);

      // ------------------------
      // Organizations in report
      // ------------------------

      addReportSection("Related Organizations");

      const reportOrganizationRows =
        projectOrganizations.length > 0
          ? projectOrganizations.map((organization, index) => [
              index + 1,
              getOrgLabel(organization.organizationId),
              getOrgStatusLabel(organization.organizationStatusId),
              organization.organizationId,
            ])
          : [["", "No related organizations", "", ""]];

      addReportTable(
        ["Number", "Organization", "Organization Status", "Organization ID"],
        reportOrganizationRows,
      );

      // ------------------------
      // Participants in report
      // ------------------------

      addReportSection("Project Participants");

      const reportParticipantRows =
        projectParticipants.length > 0
          ? projectParticipants.map((participant, index) => [
              index + 1,
              getEmployeeLabel(participant.employeeId),
              getPositionLabel(participant.positionId),
              participant.employeeId,
            ])
          : [["", "No participants added", "", ""]];

      addReportTable(
        ["Number", "Participant", "Position", "Employee ID"],
        reportParticipantRows,
      );

      // ------------------------
      // Memos in report
      // ------------------------

      addReportSection("Project Memos");

      const reportMemoRows =
        sortedProjectMemos.length > 0
          ? sortedProjectMemos.map((memo, index) => [
              index + 1,
              formatExcelDateOnly(memo.memoDate),
              getEmployeeLabel(memo.employeeId),
              getPositionLabel(memo.positionId),
            ])
          : [["", "No memos available", "", ""]];

      // This compact table makes it easy to scan memo metadata.
      addReportTable(
        ["Number", "Memo Date", "Employee", "Position"],
        reportMemoRows,
      );

      // Add each memo again as a readable full-width text block.
      if (sortedProjectMemos.length > 0) {
        sortedProjectMemos.forEach((memo, index) => {
          reportSheet.mergeCells(`A${currentRow}:D${currentRow}`);

          const memoHeadingCell = reportSheet.getCell(`A${currentRow}`);

          memoHeadingCell.value =
            `Memo ${index + 1} — ` +
            `${formatExcelDateOnly(memo.memoDate)} — ` +
            `${getEmployeeLabel(memo.employeeId)}`;

          memoHeadingCell.font = {
            bold: true,
            color: { argb: excelColors.text },
          };

          memoHeadingCell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: excelColors.lightBlue },
          };

          memoHeadingCell.alignment = {
            vertical: "middle",
            horizontal: "left",
            wrapText: true,
          };

          memoHeadingCell.border = {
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

          reportSheet.getRow(currentRow).height = 24;
          currentRow += 1;

          reportSheet.mergeCells(`A${currentRow}:D${currentRow}`);

          const memoTextCell = reportSheet.getCell(`A${currentRow}`);
          const memoText = getMemoText(memo) || "(Empty memo)";

          memoTextCell.value = memoText;
          memoTextCell.alignment = {
            vertical: "top",
            horizontal: "left",
            wrapText: true,
          };

          memoTextCell.border = {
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

          // Estimate a readable row height while limiting extremely long memos.
          const estimatedLines = Math.max(
            2,
            Math.ceil(String(memoText).length / 95),
          );

          reportSheet.getRow(currentRow).height = Math.min(
            180,
            estimatedLines * 18,
          );

          // Leave a blank row before the next memo or report section.
          currentRow += 2;
        });
      }

      // ------------------------
      // Images in report
      // ------------------------

      addReportSection("Project Images");

      const reportImageRows =
        imageNames.length > 0
          ? imageNames.map((filename, index) => [
              index + 1,
              filename,
              imageCaptions[index] || "",
              `${coverImagePath}${filename}`,
            ])
          : [["", "No project images", "", ""]];

      const imageHeaderRow = reportSheet.getRow(currentRow);

      ["Number", "Filename", "Caption", "Image URL"].forEach(
        (header, index) => {
          imageHeaderRow.getCell(index + 1).value = header;
        },
      );

      applyTableHeaderStyle(imageHeaderRow);
      currentRow += 1;

      reportImageRows.forEach((values, index) => {
        const row = reportSheet.getRow(currentRow);

        values.forEach((value, cellIndex) => {
          row.getCell(cellIndex + 1).value = safeExcelValue(value);
        });

        const imageUrl = values[3];

        if (imageUrl) {
          const urlCell = row.getCell(4);

          urlCell.value = {
            text: imageUrl,
            hyperlink: imageUrl,
          };

          urlCell.font = {
            color: { argb: "0563C1" },
            underline: true,
          };
        }

        applyDataRowStyle(row, index);

        /*
         * applyDataRowStyle sets the standard font, so we restore
         * hyperlink styling after applying the row style.
         */
        if (imageUrl) {
          row.getCell(4).font = {
            color: { argb: "0563C1" },
            underline: true,
          };
        }

        currentRow += 1;
      });

      // =====================================================
      // SHEET 2: SECTORS
      // =====================================================

      const sectorSheet = workbook.addWorksheet("Sectors", {
        views: [
          {
            state: "frozen",
            ySplit: 3,
          },
        ],
      });

      sectorSheet.columns = [
        { key: "number", width: 12 },
        { key: "sector", width: 55 },
        { key: "sectorId", width: 18 },
      ];

      addWorksheetTitle(
        sectorSheet,
        "Project Sectors",
        projectDetails.projectName || "",
        "C",
      );

      const sectorHeader = sectorSheet.getRow(3);

      sectorHeader.values = ["Number", "Sector", "Sector ID"];

      applyTableHeaderStyle(sectorHeader);

      const sectorRows =
        selectedSectorIds.length > 0
          ? selectedSectorIds.map((sectorId, index) => ({
              number: index + 1,
              sector: getSectorLabel(sectorId),
              sectorId,
            }))
          : [
              {
                number: "",
                sector: "No sectors assigned",
                sectorId: "",
              },
            ];

      sectorRows.forEach((sector, index) => {
        const row = sectorSheet.addRow(sector);
        applyDataRowStyle(row, index);
      });

      sectorSheet.autoFilter = {
        from: "A3",
        to: "C3",
      };

      // =====================================================
      // SHEET 3: ORGANIZATIONS
      // =====================================================

      const organizationSheet = workbook.addWorksheet("Organizations", {
        views: [
          {
            state: "frozen",
            ySplit: 3,
          },
        ],
      });

      organizationSheet.columns = [
        { key: "number", width: 12 },
        { key: "organization", width: 45 },
        { key: "status", width: 30 },
        { key: "organizationId", width: 20 },
      ];

      addWorksheetTitle(
        organizationSheet,
        "Related Organizations",
        projectDetails.projectName || "",
        "D",
      );

      const organizationHeader = organizationSheet.getRow(3);

      organizationHeader.values = [
        "Number",
        "Organization",
        "Status",
        "Organization ID",
      ];

      applyTableHeaderStyle(organizationHeader);

      const organizationRows =
        projectOrganizations.length > 0
          ? projectOrganizations.map((organization, index) => ({
              number: index + 1,
              organization: getOrgLabel(organization.organizationId),
              status: getOrgStatusLabel(organization.organizationStatusId),
              organizationId: organization.organizationId,
            }))
          : [
              {
                number: "",
                organization: "No related organizations",
                status: "",
                organizationId: "",
              },
            ];

      organizationRows.forEach((organization, index) => {
        const row = organizationSheet.addRow(organization);

        applyDataRowStyle(row, index);
      });

      organizationSheet.autoFilter = {
        from: "A3",
        to: "D3",
      };

      // =====================================================
      // SHEET 4: PARTICIPANTS
      // =====================================================

      const participantSheet = workbook.addWorksheet("Participants", {
        views: [
          {
            state: "frozen",
            ySplit: 3,
          },
        ],
      });

      participantSheet.columns = [
        { key: "number", width: 12 },
        { key: "participant", width: 42 },
        { key: "position", width: 34 },
        { key: "employeeId", width: 18 },
      ];

      addWorksheetTitle(
        participantSheet,
        "Project Participants",
        projectDetails.projectName || "",
        "D",
      );

      const participantHeader = participantSheet.getRow(3);

      participantHeader.values = [
        "Number",
        "Participant",
        "Position",
        "Employee ID",
      ];

      applyTableHeaderStyle(participantHeader);

      const participantRows =
        projectParticipants.length > 0
          ? projectParticipants.map((participant, index) => ({
              number: index + 1,
              participant: getEmployeeLabel(participant.employeeId),
              position: getPositionLabel(participant.positionId),
              employeeId: participant.employeeId,
            }))
          : [
              {
                number: "",
                participant: "No participants added",
                position: "",
                employeeId: "",
              },
            ];

      participantRows.forEach((participant, index) => {
        const row = participantSheet.addRow(participant);

        applyDataRowStyle(row, index);
      });

      participantSheet.autoFilter = {
        from: "A3",
        to: "D3",
      };

      // =====================================================
      // SHEET 5: MEMOS
      // =====================================================

      const memoSheet = workbook.addWorksheet("Memos", {
        views: [
          {
            state: "frozen",
            ySplit: 3,
          },
        ],
        properties: {
          defaultRowHeight: 20,
        },
        pageSetup: {
          // Landscape gives the memo-text column more horizontal room.
          orientation: "landscape",
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          paperSize: 9,
        },
      });

      memoSheet.columns = [
        { key: "number", width: 10 },
        { key: "memoDate", width: 18 },
        { key: "employee", width: 30 },
        { key: "position", width: 28 },
        { key: "message", width: 85 },
        { key: "memoId", width: 14 },
      ];

      addWorksheetTitle(
        memoSheet,
        "Project Memos",
        projectDetails.projectName || "",
        "F",
      );

      const memoHeader = memoSheet.getRow(3);

      memoHeader.values = [
        "Number",
        "Memo Date",
        "Employee",
        "Position",
        "Memo",
        "Memo ID",
      ];

      applyTableHeaderStyle(memoHeader);

      const memoRows =
        sortedProjectMemos.length > 0
          ? sortedProjectMemos.map((memo, index) => ({
              number: index + 1,
              memoDate: formatExcelDateOnly(memo.memoDate),
              employee: getEmployeeLabel(memo.employeeId),
              position: getPositionLabel(memo.positionId),
              message: getMemoText(memo) || "(Empty memo)",
              memoId: memo.id,
            }))
          : [
              {
                number: "",
                memoDate: "",
                employee: "",
                position: "",
                message: "No memos available for this project",
                memoId: "",
              },
            ];

      memoRows.forEach((memo, index) => {
        const row = memoSheet.addRow(memo);

        applyDataRowStyle(row, index);

        // Increase the row height according to the approximate memo length.
        const estimatedLines = Math.max(
          2,
          Math.ceil(String(memo.message || "").length / 75),
        );

        row.height = Math.min(180, estimatedLines * 18);
      });

      memoSheet.autoFilter = {
        from: "A3",
        to: "F3",
      };

      // =====================================================
      // GENERATE THE FILE
      // =====================================================

      // Convert the in-memory ExcelJS workbook into an XLSX buffer.
      const buffer = await workbook.xlsx.writeBuffer();

      // Wrap the generated buffer in a browser Blob with the correct
      // MIME type for an .xlsx file.
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      // Create a temporary browser URL pointing to the Blob.
      const downloadUrl = URL.createObjectURL(blob);

      // Create a temporary HTML anchor element that will start
      // the download when clicked.
      const downloadLink = document.createElement("a");

      // Use the project code first. Fall back to the project ID,
      // and finally to the generic word "project".
      const projectCode =
        projectDetails.projectCode || projectDetails.id || "project";

      const projectName = projectDetails.projectName || "project";

      downloadLink.href = downloadUrl;

      // Create a safe filename by removing or replacing characters
      // that are invalid in file names.
      downloadLink.download =
        `${sanitizeExcelFilename(projectCode)}_` +
        `${sanitizeExcelFilename(projectName)}.xlsx`;

      // Add the temporary link to the page, click it programmatically,
      // and remove it again.
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();

      // Release the temporary Blob URL because it is no longer needed.
      URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      console.error("Failed to export project:", error);

      setFormError("Failed to export the selected project to Excel.");
    } finally {
      // This runs whether the export succeeds or fails.
      setExportingProject(false);
    }
  };

  //Helper: fetch with auth + automatic 401 handling
  const authFetch = async (url, options = {}) => {
    const token = localStorage.getItem("authToken");

    const mergedOptions = {
      ...options,
      headers: {
        ...(options.headers || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };

    const res = await fetch(url, mergedOptions);

    if (res.status === 401) {
      localStorage.removeItem("authToken");
      navigate("/login");
      throw new Error("Unauthorized - redirecting to login");
    }

    return res;
  };

  // ✅ Safe JSON reader: handles 204 / empty body without crashing
  const safeReadJson = async (res) => {
    if (!res) return null;
    if (res.status === 204) return null;

    const text = await res.text().catch(() => "");
    if (!text || !text.trim()) return null;

    try {
      return JSON.parse(text);
    } catch (e) {
      console.warn("safeReadJson: failed to parse JSON:", e);
      return null;
    }
  };

  const { selectedProjectId, setSelectedProjectId, projects, setProjects } =
    useContext(ProjectContext);
  const { hasRole, hasAnyRole } = useAuth();
  const archivedProject = useArchivedProject();
  const canEditProject = !archivedProject && hasAnyRole("ADMIN", "PROJECT_MANAGER");
  const canDeleteProject = !archivedProject && hasRole("ADMIN");

  const [projectDetails, setProjectDetails] = useState(null);
  const { confirmDiscardUnsavedChanges, hasUnsavedChanges } = useUnsavedChanges();
  const coreSave = useProjectAutosave({
    projectId: selectedProjectId, authFetch, enabled: canEditProject && String(projectDetails?.id) === String(selectedProjectId),
    validate: value => {
      if (!value.projectName?.trim() || !value.projectCode?.trim()) return "Project name and code are required.";
      if (!value.projectDate || !value.projectStart || !value.projectEnd) return "Complete the project date, start and end before saving.";
      return validateProjectDates(value);
    },
    onSaved: (saved, sent) => {
      setProjectDetails(previous => {
        if (String(previous?.id) !== String(saved.id)) return previous;
        const next = { ...previous, assessmentSummary: saved.assessmentSummary };
        for (const key of Object.keys(sent)) if (String(previous[key] ?? "") === String(sent[key] ?? "")) next[key] = saved[key];
        return next;
      });
      setProjects(previous => previous.map(project => project.id === saved.id ? { ...project, projectName: saved.projectName } : project));
    }
  });
  const hasUnsavedProjectChanges = coreSave.dirty;
  const [sectorBusy, setSectorBusy] = useState(false);
  useUnsavedChange(
    `project-${selectedProjectId || "none"}`,
    hasUnsavedProjectChanges,
  );
  const [loading, setLoading] = useState(false);
  const [exportingProject, setExportingProject] = useState(false);

  const [projectStatuses, setProjectStatuses] = useState([]);
  const [projectTypes, setProjectTypes] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [availableParentProjects, setAvailableParentProjects] = useState([]);

  // ✅ Sector-related state
  const [sectorOptions, setSectorOptions] = useState([]);
  const [selectedSectorIds, setSelectedSectorIds] = useState([]);
  const [currentProjectSectorLinks, setCurrentProjectSectorLinks] = useState(
    [],
  );

  // ✅ Cover image upload state
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadError, setUploadError] = useState("");
  useUnsavedChange(`project-links-${selectedProjectId}`, sectorBusy || uploadingCover);

  // ✅ Slideshow state (for multiple images)
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  // ✅ Related organizations state
  const [allOrganizationOptions, setAllOrganizationOptions] = useState([]);
  const [projectOrgOptions, setProjectOrgOptions] = useState([]);
  const [orgStatusOptions, setOrgStatusOptions] = useState([]);
  const [projectOrganizations, setProjectOrganizations] = useState([]);
  const [selectedOrgId, setSelectedOrgId] = useState("");
  const [selectedOrgStatusId, setSelectedOrgStatusId] = useState("");

  // ✅ Participants (employee_project) state
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [positionOptions, setPositionOptions] = useState([]); // for displaying labels only
  const [projectParticipants, setProjectParticipants] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [participantError, setParticipantError] = useState("");

  // ✅ form-level + field-level error state
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const getFieldError = (fieldName) => fieldErrors?.[fieldName];
  const hasError = (fieldName) => Boolean(fieldErrors?.[fieldName]);

  const inputClass = (fieldName) =>
    `${styles.textInput} ${hasError(fieldName) ? styles.inputError : ""}`;

  // =========================
  // ✅ CAPTION SYNC HELPERS
  // =========================
  const parseCaptions = (raw) => {
    if (raw == null) return [];
    const str = String(raw);
    if (!str.length) return [];
    return str.split(CAPTION_DELIM).map((s) => s ?? "");
  };

  const buildCaptionString = (arr) => (arr || []).join(CAPTION_DELIM);

  const parseImages = (project) => {
    const raw = project?.projectCoverImage;
    return raw
      ? String(raw)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  };

  const normalizeProjectCaptions = (project) => {
    if (!project) return project;

    const imgs = parseImages(project);
    const caps = parseCaptions(project.projectCoverImageCaption);

    while (caps.length < imgs.length) caps.push("");
    if (caps.length > imgs.length) caps.length = imgs.length;

    return {
      ...project,
      projectCoverImageCaption: buildCaptionString(caps),
    };
  };

  // 🔍 Derive image list from comma-separated string
  const imageNames = useMemo(() => {
    return projectDetails?.projectCoverImage
      ? projectDetails.projectCoverImage
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  }, [projectDetails?.projectCoverImage]);

  // ✅ Captions array derived from delimiter-string (kept in sync with imageNames)
  const imageCaptions = useMemo(() => {
    const caps = parseCaptions(projectDetails?.projectCoverImageCaption);
    const len = imageNames.length;

    const next = Array.from({ length: len }, (_, i) => caps[i] ?? "");
    return next;
  }, [projectDetails?.projectCoverImageCaption, imageNames.length]);

  // ✅ Update caption for a specific image index (writes back to delimiter-string)
  const setCaptionAtIndex = (idx, captionText) => {
    const nextCaptions = [...imageCaptions];
    nextCaptions[idx] = captionText;
    coreSave.edit({ projectCoverImageCaption: buildCaptionString(nextCaptions) }, projectDetails);
    setProjectDetails((prev) => {
      if (!prev) return prev;

      const imgs = parseImages(prev);
      const caps = parseCaptions(prev.projectCoverImageCaption);

      while (caps.length < imgs.length) caps.push("");
      if (caps.length > imgs.length) caps.length = imgs.length;

      if (imgs.length === 0) return prev;

      const safeIdx = Math.max(0, Math.min(idx, imgs.length - 1));
      caps[safeIdx] = captionText ?? "";

      return {
        ...prev,
        projectCoverImageCaption: buildCaptionString(caps),
      };
    });
  };

  // ✅ Zoom modal state + helpers (gallery-aware)
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(0);

  const openZoomByIndex = (idx) => {
    if (!imageNames?.length) return;
    const safeIdx = Math.max(0, Math.min(idx, imageNames.length - 1));
    setZoomIndex(safeIdx);
    setZoomOpen(true);
  };

  const openZoomByName = (filename) => {
    if (!filename) return;
    const idx = imageNames.findIndex((n) => n === filename);
    openZoomByIndex(idx >= 0 ? idx : 0);
  };

  const closeZoom = () => setZoomOpen(false);

  // keep slideshow in sync when navigating inside modal
  const handleZoomChangeIndex = (nextIdx) => {
    setZoomIndex(nextIdx);
    setCurrentImageIndex(nextIdx);
  };

  // Reset slideshow index when image list changes
  useEffect(() => {
    setCurrentImageIndex(0);
  }, [projectDetails?.projectCoverImage]);

  // Fetch full project details from backend when selectedProjectId changes
  useEffect(() => {
    if (!selectedProjectId) return;
    let active = true;

    const fetchProjectDetails = async () => {
      try {
        setLoading(true);
        setFormError("");
        setFieldErrors({});

        const response = await authFetch(
          `${BASE_URL}/api/projects/${selectedProjectId}`,
          { headers: { "Content-Type": "application/json" } },
        );

        if (!response.ok) throw new Error("Failed to fetch project details");
        const projectDetailsData = await response.json();

        if (!active) return;
        // ✅ normalize captions length to match images
        setProjectDetails(normalizeProjectCaptions(projectDetailsData));
      } catch (error) {
        console.error("Error fetching project details:", error);
        if (!active) return;
        setFormError("Failed to load project details.");
      } finally {
        setLoading(false);
      }
    };

    fetchProjectDetails();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  // Fetch sectors list
  useEffect(() => {
    const fetchSectors = async () => {
      try {
        const res = await authFetch(`${BASE_URL}/api/sectors/active`, {
          headers: { "Content-Type": "application/json" },
        });
        if (!res.ok) throw new Error("Failed to fetch sectors");
        const data = await res.json();
        setSectorOptions(Array.isArray(data) ? data : []);
      } catch (e) {
        console.error("Error fetching sectors:", e);
        setSectorOptions([]);
      }
    };
    fetchSectors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch existing project-sector links
  useEffect(() => {
    if (!selectedProjectId) {
      setCurrentProjectSectorLinks([]);
      setSelectedSectorIds([]);
      return;
    }
    const fetchProjectSectors = async () => {
      try {
        const res = await authFetch(`${BASE_URL}/api/project-sectors/active`, {
          headers: { "Content-Type": "application/json" },
        });
        if (!res.ok) throw new Error("Failed to fetch project-sector links");
        const links = await res.json();
        const byProject = (Array.isArray(links) ? links : []).filter(
          (ps) => String(ps.projectId) === String(selectedProjectId),
        );
        setCurrentProjectSectorLinks(byProject);
        setSelectedSectorIds(byProject.map((ps) => String(ps.sectorId)));
      } catch (e) {
        console.error("Error fetching project sectors:", e);
        setCurrentProjectSectorLinks([]);
        setSelectedSectorIds([]);
      }
    };
    fetchProjectSectors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  useEffect(() => {
    const fetchProjectStatuses = async () => {
      try {
        const response = await authFetch(
          `${BASE_URL}/api/project-statuses/active`,
          { headers: { "Content-Type": "application/json" } },
        );

        if (!response.ok) throw new Error("Failed to fetch project statuses");
        const statuses = await response.json();
        setProjectStatuses(statuses);
      } catch (error) {
        console.error("Error fetching project statuses:", error);
      }
    };

    fetchProjectStatuses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const fetchAvailableParentProjects = async () => {
      try {
        const response = await authFetch(`${BASE_URL}/api/projects/ids-names`, {
          headers: { "Content-Type": "application/json" },
        });

        if (!response.ok) throw new Error("Failed to fetch project list");
        const allProjects = await response.json();

        const filteredProjects = allProjects.filter(
          (p) => p.id.toString() !== selectedProjectId,
        );

        setAvailableParentProjects(filteredProjects);
      } catch (error) {
        console.error("Error fetching parent projects:", error);
      }
    };

    fetchAvailableParentProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  useEffect(() => {
    const fetchTypesAndAddresses = async () => {
      try {
        const [typeRes, addressRes] = await Promise.all([
          authFetch(`${BASE_URL}/api/project-types/active`, {
            headers: { "Content-Type": "application/json" },
          }),
          authFetch(`${BASE_URL}/api/addresses/active`, {
            headers: { "Content-Type": "application/json" },
          }),
        ]);

        if (!typeRes.ok) throw new Error("Failed to fetch project types");
        if (!addressRes.ok) throw new Error("Failed to fetch addresses");

        const typesData = await typeRes.json();
        const addressesData = await addressRes.json();

        setProjectTypes(typesData);
        setAddresses(addressesData);
      } catch (error) {
        console.error("Error fetching types or addresses:", error);
      }
    };

    fetchTypesAndAddresses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ✅ fetch all org options (safe for 204 too)
  useEffect(() => {
    const fetchAllOrgOptions = async () => {
      try {
        const res = await authFetch(
          `${BASE_URL}/api/organizations/active/options`,
          { headers: { "Content-Type": "application/json" } },
        );

        const data = await safeReadJson(res);
        setAllOrganizationOptions(Array.isArray(data) ? data : []);
      } catch (e) {
        console.error("Error fetching all organization options:", e);
        setAllOrganizationOptions([]);
      }
    };
    fetchAllOrgOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ✅ fetch organization statuses
  useEffect(() => {
    const fetchOrgStatuses = async () => {
      try {
        const res = await authFetch(
          `${BASE_URL}/api/organization-statuses/active`,
          { headers: { "Content-Type": "application/json" } },
        );
        if (!res.ok) throw new Error("Failed to fetch organization statuses");
        const data = await res.json();
        setOrgStatusOptions(Array.isArray(data) ? data : []);
      } catch (e) {
        console.error("Error fetching org statuses:", e);
        setOrgStatusOptions([]);
      }
    };
    fetchOrgStatuses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ✅ project-aware org options + project_organization rows
  useEffect(() => {
    if (!selectedProjectId) {
      setProjectOrgOptions([]);
      setProjectOrganizations([]);
      setSelectedOrgId("");
      setSelectedOrgStatusId("");
      return;
    }

    const loadProjectOrgOptions = async (projectId) => {
      try {
        const res = await authFetch(
          `${BASE_URL}/api/organizations/by-project/${projectId}/options`,
          { headers: { "Content-Type": "application/json" } },
        );

        if (!res.ok) {
          setProjectOrgOptions(allOrganizationOptions);
          return;
        }

        const data = await safeReadJson(res);
        const arr = Array.isArray(data) ? data : [];
        setProjectOrgOptions(arr.length > 0 ? arr : allOrganizationOptions);
      } catch (e) {
        console.error("Error fetching project-aware org options:", e);
        setProjectOrgOptions(allOrganizationOptions);
      }
    };

    const loadProjectOrganizations = async (projectId) => {
      try {
        const res = await authFetch(
          `${BASE_URL}/api/project-organizations/active`,
          { headers: { "Content-Type": "application/json" } },
        );
        if (!res.ok) throw new Error("Failed to fetch project organizations");
        const data = await res.json();
        const byProject = (Array.isArray(data) ? data : []).filter(
          (po) => String(po.projectId) === String(projectId),
        );
        setProjectOrganizations(byProject);
      } catch (e) {
        console.error("Error fetching project organizations:", e);
        setProjectOrganizations([]);
      }
    };

    loadProjectOrgOptions(selectedProjectId);
    loadProjectOrganizations(selectedProjectId);
    setSelectedOrgId("");
    setSelectedOrgStatusId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId, allOrganizationOptions]);

  // ✅ Participants: load employees + positions once (positions only used for label)
  useEffect(() => {
    const loadEmployeesAndPositions = async () => {
      try {
        const [empRes, posRes] = await Promise.all([
          authFetch(`${BASE_URL}/api/employees/active`, {
            headers: { "Content-Type": "application/json" },
          }),
          authFetch(`${BASE_URL}/api/positions/active`, {
            headers: { "Content-Type": "application/json" },
          }),
        ]);

        const empData = await safeReadJson(empRes);
        const posData = await safeReadJson(posRes);

        setEmployeeOptions(Array.isArray(empData) ? empData : []);
        setPositionOptions(Array.isArray(posData) ? posData : []);
      } catch (e) {
        console.error("Error fetching employees/positions:", e);
        setEmployeeOptions([]);
        setPositionOptions([]);
      }
    };

    loadEmployeesAndPositions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ✅ Participants: load project participants whenever project changes
  useEffect(() => {
    if (!selectedProjectId) {
      setProjectParticipants([]);
      setSelectedEmployeeId("");
      setParticipantError("");
      return;
    }

    const loadParticipants = async (projectId) => {
      try {
        setParticipantError("");
        const res = await authFetch(
          `${BASE_URL}/api/employee-projects/active`,
          {
            headers: { "Content-Type": "application/json" },
          },
        );

        const data = await safeReadJson(res);
        const all = Array.isArray(data) ? data : [];
        const byProject = all.filter(
          (ep) => String(ep.projectId) === String(projectId),
        );
        setProjectParticipants(byProject);
      } catch (e) {
        console.error("Error loading project participants:", e);
        setProjectParticipants([]);
      }
    };

    loadParticipants(selectedProjectId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  const handleProjectInputChange = (e) => {
    const { name, value } = e.target;
    coreSave.edit({ [name]: value }, projectDetails, e.target.tagName === "SELECT");
    setProjectDetails((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ✅ Upload cover image via FormData (appends on backend)
  const uploadCoverImage = async (file) => {
    if (!canEditProject) return;
    if (!file || !projectDetails?.id) return;
    if (coreSave.dirty) { setUploadError("Wait for project changes to save before uploading a picture."); return; }

    setUploadError("");
    setUploadingCover(true);

    try {
      const token = localStorage.getItem("authToken");
      const formData = new FormData();
      formData.append("file", file);

      const response = await withProjectSave(projectDetails.id, () => fetch(
        `${BASE_URL}/api/projects/${projectDetails.id}/cover-image`,
        {
          method: "POST",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: formData,
        },
      ));

      if (response.status === 401) {
        localStorage.removeItem("authToken");
        navigate("/login");
        throw new Error("Unauthorized - redirecting to login");
      }

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || "Failed to upload cover image");
      }

      const updatedProject = await response.json();

      // ✅ normalize captions length to match images
      const normalized = normalizeProjectCaptions(updatedProject);
      const uploadedNames = (normalized.projectCoverImage || "").split(",").map(name => name.trim()).filter(Boolean);
      setCurrentImageIndex(Math.max(0, uploadedNames.length - 1));
      setProjectDetails(previous => ({ ...previous, projectCoverImage: normalized.projectCoverImage, projectCoverImageCaption: normalized.projectCoverImageCaption }));

      setProjects((prev) =>
        prev.map((p) =>
          p.id === normalized.id
            ? { ...p, projectName: normalized.projectName }
            : p,
        ),
      );
    } catch (err) {
      console.error(err);
      setUploadError(err.message || "Upload failed");
    } finally {
      setUploadingCover(false);
    }
  };

  const handleCoverDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) uploadCoverImage(file);
  };

  const handleCoverDragOver = (e) => e.preventDefault();

  const handleCoverFileInput = (e) => {
    const file = e.target.files?.[0];
    if (file) uploadCoverImage(file);
  };

  // ✅ Delete image + preserve captions even if backend wipes them
  const handleDeleteImage = async (filename) => {
    if (!canEditProject) return;
    if (!projectDetails?.id) return;
    if (coreSave.dirty || uploadingCover) { setUploadError("Wait for changes to save before deleting a picture."); return; }
    if (!window.confirm(`Delete image "${filename}" from this project?`))
      return;

    setUploadingCover(true);
    // snapshot current mapping: filename -> caption (by index)
    const prevImages = parseImages(projectDetails);
    const prevCaps = parseCaptions(projectDetails.projectCoverImageCaption);
    const captionByName = new Map(
      prevImages.map((img, i) => [img, prevCaps[i] ?? ""]),
    );

    try {
      const response = await withProjectSave(projectDetails.id, () => authFetch(
        `${BASE_URL}/api/projects/${
          projectDetails.id
        }/cover-image/${encodeURIComponent(filename)}`,
        { method: "DELETE" },
      ));

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || "Failed to delete image");
      }

      const updatedProjectRaw = await response.json();
      const updatedImages = parseImages(updatedProjectRaw);

      // rebuild captions for remaining images using old mapping
      const rebuiltCaps = updatedImages.map(
        (img) => captionByName.get(img) ?? "",
      );
      const rebuiltCaptionString = buildCaptionString(rebuiltCaps);

      const backendCaps = parseCaptions(
        updatedProjectRaw?.projectCoverImageCaption,
      );

      // If backend wiped or shortened captions, override with rebuilt
      const backendLooksBad =
        !updatedProjectRaw?.projectCoverImageCaption ||
        (updatedImages.length > 0 && backendCaps.length === 0) ||
        backendCaps.length < updatedImages.length;

      let finalProject = backendLooksBad
        ? {
            ...updatedProjectRaw,
            projectCoverImageCaption: rebuiltCaptionString,
          }
        : normalizeProjectCaptions(updatedProjectRaw);

      if (backendLooksBad) coreSave.edit({ projectCoverImageCaption: rebuiltCaptionString }, updatedProjectRaw, true);

      setProjectDetails(previous => ({ ...previous, projectCoverImage: finalProject.projectCoverImage, projectCoverImageCaption: finalProject.projectCoverImageCaption }));

      // keep indices in bounds
      setCurrentImageIndex((prevIdx) => {
        if (updatedImages.length === 0) return 0;
        return Math.min(prevIdx, updatedImages.length - 1);
      });

      setZoomIndex((prevIdx) => {
        if (updatedImages.length === 0) return 0;
        return Math.min(prevIdx, updatedImages.length - 1);
      });

      setProjects((prev) =>
        prev.map((p) =>
          p.id === finalProject.id
            ? { ...p, projectName: finalProject.projectName }
            : p,
        ),
      );
    } catch (err) {
      console.error(err);
      setFormError(err.message || "Error deleting image.");
    } finally { setUploadingCover(false); }
  };

  const handleToggleSector = async (sectorIdStr, checked) => {
    if (sectorBusy || !canEditProject) return;
    if (!checked) { await handleRemoveSectorClick(sectorIdStr); return; }
    setSectorBusy(true); setFormError("");
    try {
      const response = await authFetch(`${BASE_URL}/api/project-sectors`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: Number(selectedProjectId), sectorId: Number(sectorIdStr) })
      });
      if (!response.ok) throw new Error("Could not add the sector. Check the saved sectors before retrying.");
      const listResponse = await authFetch(`${BASE_URL}/api/project-sectors/active`, { cache: "no-store" });
      if (!listResponse.ok) throw new Error("Sector may have saved. Reload the project to check before retrying.");
      const links = (await listResponse.json()).filter(link => String(link.projectId) === String(selectedProjectId));
      setCurrentProjectSectorLinks(links);
      setSelectedSectorIds(links.map(link => String(link.sectorId)));
    } catch (error) { setFormError(error.message); }
    finally { setSectorBusy(false); }
  };

  const handleRemoveSectorClick = async (sectorId) => {
    if (sectorBusy || !canEditProject) return;
    const link = currentProjectSectorLinks.find(
      (l) => String(l.sectorId) === String(sectorId),
    );

    if (!link) {
      setSelectedSectorIds((prev) =>
        prev.filter((id) => String(id) !== String(sectorId)),
      );
      return;
    }

    if (!window.confirm("Remove this sector from the project?")) return;
    setSectorBusy(true);

    try {
      const res = await authFetch(
        `${BASE_URL}/api/project-sectors/${link.id}`,
        {
          method: "DELETE",
        },
      );
      if (!res.ok) throw new Error("Failed to delete sector link");

      setCurrentProjectSectorLinks((prev) =>
        prev.filter((l) => l.id !== link.id),
      );
      setSelectedSectorIds((prev) =>
        prev.filter((id) => String(id) !== String(sectorId)),
      );
    } catch (e) {
      console.error(e);
      setFormError("Failed to delete sector link.");
    } finally { setSectorBusy(false); }
  };

  const handleAddProjectOrganization = async () => {
    if (!projectDetails?.id) {
      setFormError("No project is selected.");
      return;
    }
    if (!selectedOrgId || !selectedOrgStatusId) {
      setFormError("Please select both organization and status.");
      return;
    }

    try {
      const res = await authFetch(`${BASE_URL}/api/project-organizations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: Number(projectDetails.id),
          organizationId: Number(selectedOrgId),
          organizationStatusId: Number(selectedOrgStatusId),
        }),
      });

      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(msg || "Failed to add organization to project.");
      }

      const projectId = projectDetails.id;

      const reloadPO = await authFetch(
        `${BASE_URL}/api/project-organizations/active`,
        { headers: { "Content-Type": "application/json" } },
      );
      if (reloadPO.ok) {
        const data = await reloadPO.json();
        const byProject = (Array.isArray(data) ? data : []).filter(
          (po) => String(po.projectId) === String(projectId),
        );
        setProjectOrganizations(byProject);
      }

      setSelectedOrgId("");
      setSelectedOrgStatusId("");
    } catch (e) {
      console.error(e);
      setFormError(e.message || "Error adding organization to project.");
    }
  };

  const handleDeleteProjectOrganization = async (projectOrgId) => {
    if (!window.confirm("Remove this organization from the project?")) return;

    try {
      const res = await authFetch(
        `${BASE_URL}/api/project-organizations/${projectOrgId}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error("Failed to delete project organization.");

      setProjectOrganizations((prev) =>
        prev.filter((po) => po.id !== projectOrgId),
      );
    } catch (e) {
      console.error(e);
      setFormError(e.message || "Error deleting project organization.");
    }
  };

  // ✅ Participants: helper to get employee's position id from EmployeeDTO
  const getEmployeePositionId = (employeeId) => {
    const e = (employeeOptions || []).find(
      (x) => String(x.id) === String(employeeId),
    );
    if (!e) return null;

    // supports either "positionId" OR "position: { id }"
    const pid =
      e.positionId || (e.position && e.position.id) || e.position_id || null;

    return pid ? Number(pid) : null;
  };

  // ✅ Participants: add / delete (role auto from employee)
  const handleAddParticipant = async () => {
    if (!projectDetails?.id) {
      setParticipantError("No project is selected.");
      return;
    }
    if (!selectedEmployeeId) {
      setParticipantError("Please select an employee.");
      return;
    }

    const positionId = getEmployeePositionId(selectedEmployeeId);
    if (!positionId) {
      setParticipantError(
        "Could not find this employee's positionId. Make sure EmployeeDTO includes positionId (or position.id).",
      );
      return;
    }

    try {
      setParticipantError("");

      const res = await authFetch(`${BASE_URL}/api/employee-projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: Number(projectDetails.id),
          employeeId: Number(selectedEmployeeId),
          positionId: Number(positionId),
        }),
      });

      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(msg || "Failed to add participant.");
      }

      // reload participants for this project
      const reload = await authFetch(
        `${BASE_URL}/api/employee-projects/active`,
        {
          headers: { "Content-Type": "application/json" },
        },
      );
      const data = await safeReadJson(reload);
      const all = Array.isArray(data) ? data : [];
      const byProject = all.filter(
        (ep) => String(ep.projectId) === String(projectDetails.id),
      );
      setProjectParticipants(byProject);

      setSelectedEmployeeId("");
    } catch (e) {
      console.error(e);
      setParticipantError(e.message || "Error adding participant.");
    }
  };

  const handleDeleteParticipant = async (participantId) => {
    if (!window.confirm("Remove this participant from the project?")) return;

    try {
      const res = await authFetch(
        `${BASE_URL}/api/employee-projects/${participantId}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(msg || "Failed to remove participant.");
      }

      setProjectParticipants((prev) =>
        prev.filter((p) => p.id !== participantId),
      );
    } catch (e) {
      console.error(e);
      setFormError(e.message || "Error deleting participant.");
    }
  };

  const autoResize = (textarea) => {
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  };

  const handleDelete = async () => {
    if (!canDeleteProject) return;
    if (!window.confirm("Are you sure you want to delete this project?"))
      return;

    try {
      const response = await authFetch(
        `${BASE_URL}/api/projects/${projectDetails.id}`,
        { method: "DELETE" },
      );

      if (!response.ok) {
        throw new Error(
          await readApiError(response, "Failed to delete project."),
        );
      }

      // Successful mutations are announced by the shared notification banner.

      const updatedProjects = projects.filter(
        (p) => p.id !== projectDetails.id,
      );
      setProjects(updatedProjects);

      if (updatedProjects.length > 0) {
        setSelectedProjectId(updatedProjects[0].id.toString());
      } else {
        setSelectedProjectId("");
      }

      setProjectDetails(null);
      setSelectedSectorIds([]);
      setCurrentProjectSectorLinks([]);
      setProjectOrganizations([]);
      setProjectParticipants([]);
      setFormError("");
      setFieldErrors({});
    } catch (error) {
      console.error("Delete error:", error);
      setFormError(error.message || "Error deleting project.");
    }
  };

  const getSectorLabel = (id) => {
    const s = sectorOptions.find(
      (x) => String(x.id ?? x.sectorId ?? x.sector_id) === String(id),
    );
    return (
      s?.sectorDescription ||
      s?.sector_description ||
      s?.sectorCode ||
      s?.sector_code ||
      `Sector ${id}`
    );
  };

  const getOrgLabel = (id) => {
    const o = allOrganizationOptions.find(
      (opt) => String(opt.id ?? opt.organizationId) === String(id),
    );
    return (
      o?.name ||
      o?.organizationName ||
      o?.organization_name ||
      `Organization ${id}`
    );
  };

  const getOrgStatusLabel = (id) => {
    const s = orgStatusOptions.find(
      (opt) =>
        String(
          opt.id ?? opt.organizationStatusId ?? opt.organization_status_id,
        ) === String(id),
    );
    return (
      s?.organizationStatusName ||
      s?.organization_status_name ||
      s?.statusName ||
      `Status ${id}`
    );
  };

  // ✅ Babel-safe label builder
  const getEmployeeLabel = (id) => {
    const e = (employeeOptions || []).find((x) => String(x.id) === String(id));
    if (!e) return `Employee ${id}`;

    const fullName = `${e.firstName || ""} ${e.lastName || ""}`.trim();

    return (
      e.employeeName ||
      e.fullName ||
      e.name ||
      (fullName ? fullName : "") ||
      e.email ||
      `Employee ${id}`
    );
  };

  const getPositionLabel = (id) => {
    const p = (positionOptions || []).find((x) => String(x.id) === String(id));
    if (!p) return `Role ${id}`;
    return p.positionName || p.name || p.title || `Role ${id}`;
  };

  // ✅ org dropdown options based on "only hide when ALL statuses are used"
  const selectableOrgOptions = useMemo(() => {
    const allOrgs = Array.isArray(allOrganizationOptions)
      ? allOrganizationOptions
      : [];

    const allStatusIds = (
      Array.isArray(orgStatusOptions) ? orgStatusOptions : []
    )
      .map((s) =>
        String(s.id ?? s.organizationStatusId ?? s.organization_status_id),
      )
      .filter(Boolean);

    if (allStatusIds.length === 0) return allOrgs;

    const allStatusSet = new Set(allStatusIds);

    const usedByOrg = new Map();
    (Array.isArray(projectOrganizations) ? projectOrganizations : []).forEach(
      (po) => {
        const orgId = String(po.organizationId);
        const statusId = String(po.organizationStatusId);
        if (!orgId || !statusId) return;

        if (!usedByOrg.has(orgId)) usedByOrg.set(orgId, new Set());
        usedByOrg.get(orgId).add(statusId);
      },
    );

    return allOrgs.filter((o) => {
      const orgId = String(o.id ?? o.organizationId);
      const usedSet = usedByOrg.get(orgId);
      if (!usedSet) return true;

      for (const sid of allStatusSet) {
        if (!usedSet.has(sid)) return true;
      }
      return false;
    });
  }, [allOrganizationOptions, orgStatusOptions, projectOrganizations]);

  // ✅ employee dropdown options — remove already-added employees
  const selectableEmployeeOptions = useMemo(() => {
    const all = Array.isArray(employeeOptions) ? employeeOptions : [];
    const used = new Set(
      (Array.isArray(projectParticipants) ? projectParticipants : []).map((p) =>
        String(p.employeeId),
      ),
    );
    return all.filter((e) => !used.has(String(e.id)));
  }, [employeeOptions, projectParticipants]);

  const hasProject = Boolean(projectDetails);

  // compute selected employee’s role label for UI hint
  const selectedEmployeeRoleLabel = useMemo(() => {
    if (!selectedEmployeeId) return "";
    const pid = getEmployeePositionId(selectedEmployeeId);
    return pid ? getPositionLabel(pid) : "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEmployeeId, positionOptions]);

  return (
    <div data-page-shell="wrapper" className={styles.projectContainer}>
      {!hasProject && (
        <div className={styles.emptyState}>
          <FiImage />
          <div>
            <h3 style={{ margin: 0 }}>No project selected</h3>
            <p style={{ margin: 0, color: "#666" }}>
              Select a project from the dropdown to view details.
            </p>
          </div>
        </div>
      )}

      {projectDetails && (
        <div className={styles.formContainer}>
          <div className={styles.pageHeader}>
            <div className={styles.pageHeaderText}>
              <h3 className={styles.pageTitle}><RecordIcon type="project" />Project Details</h3>
              <p className={styles.pageSubtitle}>
                {getSelectedProjectName(projects, selectedProjectId)} • Update
                project info, sectors, images, organizations, and participants.
              </p>
            </div>

            <div data-action-group="header" data-financial-toolbar="true" className={styles.headerActions}>
              <ActionButton
                type="button"
                onClick={handleExportProject}
                className={styles.exportButton}
                disabled={loading || exportingProject || !projectDetails || hasUnsavedChanges || coreSave.dirty}
              >
                <FiDownload />
                {exportingProject ? "Exporting..." : "Export to Excel"}
              </ActionButton>
              {canDeleteProject && (
                <ActionButton
                  type="button"
                  onClick={handleDelete}
                  className={styles.deleteButton}
                  disabled={loading || hasUnsavedChanges || coreSave.dirty}
                >
                  <FiTrash2 />
                  Delete
                </ActionButton>
              )}
            </div>
          </div>

          {canEditProject && <AutosaveStatus save={{ ...coreSave, message: coreSave.message === "Saved" ? "" : coreSave.message }} />}
          {canEditProject && <p>Project details save automatically after a short pause. Changes to assessed information may require a new review. Wait for the corner save notification before leaving.</p>}
          {formError && (
            <ErrorBanner message={formError} onDismiss={() => setFormError("")} />
          )}

          {Object.keys(fieldErrors).length > 0 && (
            <div className={styles.errorList}>
              <ul>
                {Object.entries(fieldErrors).map(([field, message]) => (
                  <li key={field}>
                    <strong>{field}</strong>: {message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!loading && (
            <fieldset
              onBlur={coreSave.flush}
              disabled={!canEditProject || uploadingCover}
              style={{ border: 0, padding: 0, margin: "0 0 16px", minWidth: 0 }}
            >
              {/* Description */}
              <div data-mobile-tile="Description" className={styles.card}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitle}>Description</div>
                  <div className={styles.cardMeta}>Explain the project’s purpose, needs and intended work.</div>
                </div>

                <div className={styles.fullWidthField}>
                  <label htmlFor="project-description">Project Description:</label>
                  <textarea
                    id="project-description"
                    name="projectDescription"
                    value={projectDetails.projectDescription || ""}
                    onChange={(e) => {
                      handleProjectInputChange(e);
                      autoResize(e.target);
                    }}
                    ref={(el) => el && autoResize(el)}
                    className={styles.textareaInput}
                    placeholder="Write a short summary of the project..."
                  />
                </div>
              </div>
            </fieldset>
          )}

          <ProjectCloseout key={selectedProjectId} projectId={selectedProjectId} />

          <ProjectSnapshot
            projectId={selectedProjectId}
            projectName={getSelectedProjectName(projects, selectedProjectId)}
            participants={projectParticipants}
            employees={employeeOptions}
            positions={positionOptions}
          />

          <div className={styles.imageAndFormWrapper}>
            {/* Left: media card */}
            <aside className={styles.mediaColumn}>
              <div data-mobile-tile="Cover images" className={styles.card}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitle}>Cover images</div>
                  <div className={styles.cardMeta}>
                    {imageNames.length > 0
                      ? `${imageNames.length} image(s)`
                      : "No images"}
                  </div>
                </div>
<GuidanceNote data-tile-description="">Upload and browse project images. Captions provide context for each image; images do not verify project results.</GuidanceNote>

                {/* ✅ MOVED HERE: Upload block above the cover image */}
                {canEditProject && <div className={styles.sectionRowStack}>
                  <div className={styles.sectionTitle}>
                    <FiUploadCloud />
                    <span>Cover image upload</span>
                  </div>

                  <div
                    onDrop={handleCoverDrop}
                    onDragOver={handleCoverDragOver}
                    className={styles.dropzone}
                    onClick={() =>
                      document.getElementById("coverImageFileInput")?.click()
                    }
                    role="button"
                    tabIndex={0}
                  >
                    <div className={styles.dropzoneText}>
                      {uploadingCover ? (
                        <strong>Uploading…</strong>
                      ) : (
                        <>
                          <strong>Drag & drop</strong> or click to select an
                          image
                        </>
                      )}
                      <div className={styles.dropzoneHint}>
                        PNG, JPG, WEBP • recommended wide image
                      </div>
                    </div>
                  </div>

                  <input
                    id="coverImageFileInput"
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={handleCoverFileInput}
                  />

                  {uploadError && (
                    <div className={styles.inlineError}>{uploadError}</div>
                  )}
                </div>}

                <div className={styles.divider} />

                {imageNames.length > 0 ? (
                  <>
                    <div className={styles.imageShell}>
                      <img
                        src={`${coverImagePath}${imageNames[currentImageIndex]}`}
                        alt="Project Cover"
                        className={styles.coverImage}
                        style={{ cursor: "zoom-in" }}
                        onClick={() => openZoomByIndex(currentImageIndex)}
                        title="Click to open"
                      />

                      {imageNames.length > 1 && (
                        <div className={styles.galleryControls}>
                          <ActionButton
                            type="button"
                            onClick={() =>
                              setCurrentImageIndex((prev) =>
                                prev === 0 ? imageNames.length - 1 : prev - 1,
                              )
                            }
                            aria-label="Previous image"
                            className={`${styles.actionBtn} ${styles.iconOnlyBtn}`}
                            title="Previous image"
                          >
                            <FiChevronLeft />
                          </ActionButton>

                          <span className={styles.galleryCount}>
                            {currentImageIndex + 1} / {imageNames.length}
                          </span>

                          <ActionButton
                            type="button"
                            onClick={() =>
                              setCurrentImageIndex((prev) =>
                                prev === imageNames.length - 1 ? 0 : prev + 1,
                              )
                            }
                            aria-label="Next image"
                            className={`${styles.actionBtn} ${styles.iconOnlyBtn}`}
                            title="Next image"
                          >
                            <FiChevronRight />
                          </ActionButton>
                        </div>
                      )}
                    </div>

                    {/* Caption changes use the same autosave queue as core details. */}
                    <div style={{ marginTop: 12 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          marginBottom: 6,
                          fontSize: 13,
                        }}
                      >
                        Caption (current image)
                      </div>

                      <textarea
                        value={imageCaptions[currentImageIndex] || ""}
                        onChange={(e) =>
                          setCaptionAtIndex(currentImageIndex, e.target.value)
                        }
                        onBlur={coreSave.flush}
                        placeholder="Write a caption for this image..."
                        className={styles.textareaInput}
                        style={{ minHeight: 64 }}
                        disabled={!canEditProject || uploadingCover}
                      />

                      <div
                        style={{ fontSize: 12, color: "#666", marginTop: 6 }}
                      >
                        Captions save automatically after you stop typing.
                      </div>
                    </div>

                    <div className={styles.imageList}>
                      <div className={styles.imageListTitle}>
                        <strong>Images</strong>
                      </div>
                      <ul className={styles.cleanList}>
                        {imageNames.map((name) => (
                          <li key={name} className={styles.imageRow}>
                            <span
                              className={styles.filename}
                              style={{ cursor: "zoom-in" }}
                              onClick={() => openZoomByName(name)}
                              title="Click to open"
                            >
                              <DocumentLabel>{name}</DocumentLabel>
                            </span>
                            {canEditProject && <ActionButton
                              type="button"
                              onClick={() => handleDeleteImage(name)}
                              className={`${styles.actionBtn} ${styles.actionBtnDanger} ${styles.iconOnlyBtn}`}
                              aria-label={`Delete image ${name}`}
                              title={`Delete image ${name}`}
                            >
                              <FiTrash2 />
                            </ActionButton>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                ) : (
                  <div className={styles.noMedia}>
                    <FiImage />
                    <div>
                      <div style={{ fontWeight: 600 }}>No cover image yet</div>
                      <div style={{ fontSize: 12, color: "#666" }}>
                        Upload one above to show a slideshow here.
                      </div>
                    </div>
                  </div>
                )}

              </div>

              <div className={`${styles.card} ${styles.memosWrap}`}>
                  <Memos canEdit={canEditProject} />
              </div>
            </aside>

            {/* Optional metadata saves use a fresh basis and omit untouched fields. */}
            {/* Right: form */}
            <section className={styles.formContent}>
              <ProjectClassification key={selectedProjectId} projectId={selectedProjectId} authFetch={authFetch} canEdit={canEditProject} onSaved={saved => setProjectDetails(previous => ({ ...previous, ...classificationValues(saved), operatingCountryCodes: saved.operatingCountryCodes, operatingCountries: saved.operatingCountries, assessmentSummary: saved.assessmentSummary }))} />
              {loading ? (
                <div className={styles.skeletonWrap}>
                  <div className={styles.skeletonLine} />
                  <div className={styles.skeletonLine} />
                  <div className={styles.skeletonLineShort} />
                </div>
              ) : (
                <form>
                  <fieldset onBlur={coreSave.flush}
                    disabled={!canEditProject || uploadingCover}
                    style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
                  >
                  <div className={styles.grid}>
                    {/* Left column card */}
                    <div data-mobile-tile="Core details" className={styles.card}>
                      <div className={styles.cardHeader}>
                        <div className={styles.cardTitle}>Core details</div>
                        <div className={styles.cardMeta}>
                          Identify the project and record its codes and estimated costs.
                        </div>
                      </div>
<GuidanceNote data-tile-description="">Review the project’s identifying information and administrative details.</GuidanceNote>

                      <div className={styles.formGroup}>
                        <label>Project Name:</label>
                        <input
                          type="text"
                          name="projectName"
                          value={projectDetails.projectName || ""}
                          onChange={handleProjectInputChange}
                          className={inputClass("projectName")}
                        />
                        {getFieldError("projectName") && (
                          <div className={styles.fieldError}>
                            {getFieldError("projectName")}
                          </div>
                        )}
                      </div>

                      <div className={styles.formGroup}>
                        <label>Project Code:</label>
                        <input
                          type="text"
                          name="projectCode"
                          value={projectDetails.projectCode || ""}
                          onChange={handleProjectInputChange}
                          className={inputClass("projectCode")}
                        />
                        {getFieldError("projectCode") && (
                          <div className={styles.fieldError}>
                            {getFieldError("projectCode")}
                          </div>
                        )}
                      </div>

                      <div className={styles.formGroup}>
                        <label>Reference No:</label>
                        <input
                          type="text"
                          name="refProjectNo"
                          value={projectDetails.refProjectNo || ""}
                          onChange={handleProjectInputChange}
                          className={styles.textInput}
                        />
                      </div>

                      <div className={styles.formGroup}>
                        <label>Pin Code:</label>
                        <input
                          type="text"
                          name="pinCode"
                          value={projectDetails.pinCode || ""}
                          onChange={handleProjectInputChange}
                          className={styles.textInput}
                        />
                      </div>

                      <div className={styles.row2}>
                        <div className={styles.formGroup}>
                          <label>FO Support Cost (%):</label>
                          <input
                            type="number"
                            step="0.01"
                            name="foSupportCostPercent"
                            value={projectDetails.foSupportCostPercent || ""}
                            onChange={handleProjectInputChange}
                            className={styles.textInput}
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label>Own Support Cost (%):</label>
                          <input
                            type="number"
                            step="0.01"
                            name="irwSupportCostPercent"
                            value={projectDetails.irwSupportCostPercent || ""}
                            onChange={handleProjectInputChange}
                            className={styles.textInput}
                          />
                        </div>
                      </div>

                      <div className={styles.formGroup}>
                        <label>Assessment approval:</label>
                        <p>{projectApprovalLabel(projectDetails)}</p>
                        <p>Managed through Project work → Assessment. Operational status remains separate.</p>
                      </div>
                    </div>

                    {/* Right column card */}
                    <div data-mobile-tile="Schedule & type" className={styles.card}>
                      <div className={styles.cardHeader}>
                        <div className={styles.cardTitle}>Schedule & type</div>
                        <div className={styles.cardMeta}>
                          Status, dates, address
                        </div>
                      </div>
<GuidanceNote data-tile-description="">Record the planned project dates, any revised start date, and the project’s type and status.</GuidanceNote>

                      <div className={styles.formGroup}>
                        <label>Project Status:</label>
                        <SearchableSelect
                          name="projectStatusId"
                          value={projectDetails.projectStatusId || ""}
                          onChange={handleProjectInputChange}
                          className={inputClass("projectStatusId")}
                        >
                          <option value="">Select status</option>
                          {projectStatuses.map((status) => (
                            <option key={status.id} value={status.id}>
                              {status.statusName}
                            </option>
                          ))}
                        </SearchableSelect>
                        {getFieldError("projectStatusId") && (
                          <div className={styles.fieldError}>
                            {getFieldError("projectStatusId")}
                          </div>
                        )}
                      </div>

                      <div className={styles.formGroup}>
                        <label>Project Type:</label>
                        <SearchableSelect
                          name="projectTypeId"
                          value={projectDetails.projectTypeId || ""}
                          onChange={handleProjectInputChange}
                          className={inputClass("projectTypeId")}
                        >
                          <option value="">Select type</option>
                          {projectTypes.map((type) => (
                            <option key={type.id} value={type.id}>
                              {type.projectTypeName}
                            </option>
                          ))}
                        </SearchableSelect>
                        {getFieldError("projectTypeId") && (
                          <div className={styles.fieldError}>
                            {getFieldError("projectTypeId")}
                          </div>
                        )}
                      </div>

                      <div className={styles.formGroup}>
                        <label>Address:</label>
                        <SearchableSelect
                          name="addressId"
                          value={projectDetails.addressId || ""}
                          onChange={handleProjectInputChange}
                          className={styles.textInput}
                        >
                          <option value="">Select address</option>
                          {addresses.map((address) => (
                            <option key={address.id} value={address.id}>
                              {address.street || ""}, {address.city || ""},{" "}
                              {address.country}
                            </option>
                          ))}
                        </SearchableSelect>
                      </div>

                      <div className={styles.row2}>
                        <div className={styles.formGroup}>
                          <label>Project Period (Months):</label>
                          <input
                            type="number"
                            name="projectPeriodMonths"
                            value={projectDetails.projectPeriodMonths || ""}
                            onChange={handleProjectInputChange}
                            className={styles.textInput}
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label>Part Of Project:</label>
                          <SearchableSelect
                            name="partOfId"
                            value={projectDetails.partOfId || ""}
                            onChange={handleProjectInputChange}
                            className={styles.textInput}
                          >
                            <option value="">Select parent project</option>
                            {availableParentProjects.map((proj) => (
                              <option key={proj.id} value={proj.id}>
                                {proj.projectName}
                              </option>
                            ))}
                          </SearchableSelect>
                        </div>
                      </div>

                      <div className={styles.row2}>
                        <div className={styles.formGroup}>
                          <label>Project Date:</label>
                          <input
                            {...coreSave.dateEvents} type="datetime-local"
                            name="projectDate"
                            value={
                              projectDetails.projectDate
                                ? projectDetails.projectDate.slice(0, 16)
                                : ""
                            }
                            onChange={handleProjectInputChange}
                            className={inputClass("projectDate")}
                          />
                          {getFieldError("projectDate") && (
                            <div className={styles.fieldError}>
                              {getFieldError("projectDate")}
                            </div>
                          )}
                        </div>

                        <div className={styles.formGroup}>
                          <label>Project Start:</label>
                          <input
                            {...coreSave.dateEvents} type="datetime-local"
                            name="projectStart"
                            value={
                              projectDetails.projectStart
                                ? projectDetails.projectStart.slice(0, 16)
                                : ""
                            }
                            onChange={handleProjectInputChange}
                            className={inputClass("projectStart")}
                          />
                          {getFieldError("projectStart") && (
                            <div className={styles.fieldError}>
                              {getFieldError("projectStart")}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className={styles.row2}>
                        <div className={styles.formGroup}>
                          <label>Project End:</label>
                          <input
                            {...coreSave.dateEvents} type="datetime-local"
                            name="projectEnd"
                            value={
                              projectDetails.projectEnd
                                ? projectDetails.projectEnd.slice(0, 16)
                                : ""
                            }
                            onChange={handleProjectInputChange}
                            className={inputClass("projectEnd")}
                          />
                          {getFieldError("projectEnd") && (
                            <div className={styles.fieldError}>
                              {getFieldError("projectEnd")}
                            </div>
                          )}
                        </div>

                        <div className={styles.formGroup}>
                          <label>Project Start (Revised):</label>
                          <input
                            {...coreSave.dateEvents} type="datetime-local"
                            name="projectStartRev"
                            value={
                              projectDetails.projectStartRev
                                ? projectDetails.projectStartRev.slice(0, 16)
                                : ""
                            }
                            onChange={handleProjectInputChange}
                            className={styles.textInput}
                          />
                        </div>
                      </div>

                      <div className={styles.formGroup}>
                        <label>Project End (Revised):</label>
                        <input
                          {...coreSave.dateEvents} type="datetime-local"
                          name="projectEndRev"
                          value={
                            projectDetails.projectEndRev
                              ? projectDetails.projectEndRev.slice(0, 16)
                              : ""
                          }
                          onChange={handleProjectInputChange}
                          className={styles.textInput}
                        />
                      </div>
                    </div>

                    {/* Links card (includes participants UI) */}
                    <div
                      className={`${styles.card} ${styles.linksCard}`}
                      style={{ gridColumn: "1 / -1" }}
                    >
                      <div className={styles.cardHeader}>
                        <div className={styles.cardTitle}>Project Links</div>
                        <div className={styles.cardMeta}>
                          Sectors, organizations, participants
                        </div>
                      </div>

                      <div className={styles.split}>
                        {/* Sectors */}
                        <div data-mobile-tile="Sectors" className={styles.linkTile}>
                          <div className={styles.sectionTitle}>
                            <span style={{ fontWeight: 700 }}>Sectors</span>
                            <span className={styles.sectionHint}>
                              Classify the project by area of work. Selections save immediately; use “x” to remove one.
                            </span>
                          </div>

                          <div className={styles.scrollBox}>
                            {sectorOptions.length === 0 ? (
                              <div className={styles.mutedText}>
                                No sectors available
                              </div>
                            ) : (
                              sectorOptions.map((s) => {
                                const idStr = String(
                                  s.id ?? s.sectorId ?? s.sector_id,
                                );
                                const label =
                                  s.sectorDescription ||
                                  s.sector_description ||
                                  s.sectorCode ||
                                  s.sector_code ||
                                  `Sector ${idStr}`;
                                const checked =
                                  selectedSectorIds.includes(idStr);

                                return (
                                  <label
                                    key={idStr}
                                    className={styles.checkboxRow}
                                  >
                                    <input
                                      type="checkbox"
                                      disabled={sectorBusy}
                                      checked={checked}
                                      onChange={(e) =>
                                        handleToggleSector(
                                          idStr,
                                          e.target.checked,
                                        )
                                      }
                                    />
                                    <span>{label}</span>
                                  </label>
                                );
                              })
                            )}
                          </div>

                          <div style={{ marginTop: 8 }}>
                            {selectedSectorIds.length > 0 ? (
                              selectedSectorIds.map((sid) => (
                                <span key={sid} className={styles.pill}>
                                  <span>{getSectorLabel(sid)}</span>
                                  <ActionButton
                                    type="button"
                                    onClick={() => handleRemoveSectorClick(sid)}
                                    aria-label={`Remove sector ${getSectorLabel(
                                      sid,
                                    )}`}
                                    title="Remove sector"
                                    className={styles.pillRemoveBtn}
                                  >
                                    <FiX />
                                  </ActionButton>
                                </span>
                              ))
                            ) : (
                              <span className={styles.mutedText}>
                                No sectors assigned
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Organizations */}
                        <div data-mobile-tile="Related Organizations" className={styles.linkTile}>
                          <div className={styles.sectionTitle}>
                            <span style={{ fontWeight: 700 }}>
                              Related Organizations
                            </span>
                            <span className={styles.sectionHint}>
                              Link partners and funders to this project, record their role and open their assessments.
                            </span>
                          </div>

                          <div className={styles.scrollBox}>
                            {projectOrganizations.length === 0 ? (
                              <span className={styles.mutedText}>
                                No related organizations
                              </span>
                            ) : (
                              <ul className={styles.cleanList}>
                                {projectOrganizations.map((po) => (
                                  <li key={po.id} className={styles.orgRow}>
                                    <div className={styles.orgText}>
                                      <div className={styles.orgName}>
                                        {getOrgLabel(po.organizationId)}
                                      </div>
                                      <div className={styles.orgStatus}>
                                        {getOrgStatusLabel(
                                          po.organizationStatusId,
                                        )}
                                      </div>
                                    </div>
                                    <Link to={`/organisation-assessments/${po.id}`} onClick={e => { if (!confirmDiscardUnsavedChanges()) e.preventDefault(); }}>Assessment</Link>
                                    <ActionButton
                                      type="button"
                                      onClick={() =>
                                        handleDeleteProjectOrganization(po.id)
                                      }
                                      className={`${styles.actionBtn} ${styles.actionBtnDanger} ${styles.iconOnlyBtn}`}
                                      aria-label="Remove organization from project"
                                      title="Remove organization"
                                    >
                                      <FiTrash2 />
                                    </ActionButton>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className={styles.addRow}>
                            <SearchableSelect
                              value={selectedOrgId}
                              onChange={(e) => setSelectedOrgId(e.target.value)}
                              className={styles.textInput}
                            >
                              <option value="">Select organization</option>
                              {selectableOrgOptions.map((o) => (
                                <option
                                  key={o.id ?? o.organizationId}
                                  value={o.id ?? o.organizationId}
                                >
                                  {o.name ||
                                    o.organizationName ||
                                    o.organization_name}
                                </option>
                              ))}
                            </SearchableSelect>

                            <SearchableSelect
                              value={selectedOrgStatusId}
                              onChange={(e) =>
                                setSelectedOrgStatusId(e.target.value)
                              }
                              className={styles.textInput}
                            >
                              <option value="">Select status</option>
                              {orgStatusOptions.map((s) => (
                                <option
                                  key={
                                    s.id ??
                                    s.organizationStatusId ??
                                    s.organization_status_id
                                  }
                                  value={
                                    s.id ??
                                    s.organizationStatusId ??
                                    s.organization_status_id
                                  }
                                >
                                  {s.organizationStatusName ||
                                    s.organization_status_name ||
                                    s.statusName}
                                </option>
                              ))}
                            </SearchableSelect>

                            <span data-action-group="section"><ActionButton
                              type="button"
                              onClick={handleAddProjectOrganization}
                              className={styles.primaryInlineBtn}
                            >
                              <FiPlus />
                              Add
                            </ActionButton></span>
                          </div>

                          <GuidanceNote className={styles.mutedNote}>
                            An organization stays available until it has been
                            linked with every possible status for this project.
                          </GuidanceNote>
                        </div>
                      </div>

                      {/* Participants */}
                      <div data-mobile-tile="Project Participants" className={styles.linkTile} style={{ marginTop: "1.5rem" }}>
                        <div className={styles.sectionTitle}>
                          <span style={{ fontWeight: 700 }}>
                            Project Participants
                          </span>
                          <span className={styles.sectionHint}>
                            Choose who participates in this project. Each person’s role comes from their employee record.
                          </span>
                        </div>

                        <div className={styles.scrollBox}>
                          {projectParticipants.length === 0 ? (
                            <span className={styles.mutedText}>
                              No participants added
                            </span>
                          ) : (
                            <ul className={styles.cleanList}>
                              {projectParticipants.map((p) => (
                                <li key={p.id} className={styles.orgRow}>
                                  <div className={styles.orgText}>
                                    <div className={styles.orgName}>
                                      {getEmployeeLabel(p.employeeId)}
                                    </div>
                                    <div className={styles.orgStatus}>
                                      {getPositionLabel(p.positionId)}
                                    </div>
                                  </div>
                                  <ActionButton
                                    type="button"
                                    onClick={() =>
                                      handleDeleteParticipant(p.id)
                                    }
                                    className={`${styles.actionBtn} ${styles.actionBtnDanger} ${styles.iconOnlyBtn}`}
                                    aria-label="Remove participant from project"
                                    title="Remove participant"
                                  >
                                    <FiTrash2 />
                                  </ActionButton>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div
                          className={styles.addRow}
                          style={{ marginTop: 10 }}
                        >
                          <SearchableSelect
                            value={selectedEmployeeId}
                            onChange={(e) =>
                              setSelectedEmployeeId(e.target.value)
                            }
                            className={styles.textInput}
                          >
                            <option value="">Select employee</option>
                            {selectableEmployeeOptions.map((e) => {
                              const fullName = `${e.firstName || ""} ${
                                e.lastName || ""
                              }`.trim();
                              const label =
                                e.employeeName ||
                                e.fullName ||
                                e.name ||
                                (fullName ? fullName : "") ||
                                e.email ||
                                `Employee ${e.id}`;

                              return (
                                <option key={e.id} value={e.id}>
                                  {label}
                                </option>
                              );
                            })}
                          </SearchableSelect>

                          <div
                            className={styles.textInput}
                            style={{ display: "flex", alignItems: "center" }}
                          >
                            {selectedEmployeeId
                              ? selectedEmployeeRoleLabel || "Role not found"
                              : "Role: (select employee)"}
                          </div>

                          <span data-action-group="section"><ActionButton
                            type="button"
                            onClick={handleAddParticipant}
                            className={styles.primaryInlineBtn}
                          >
                            <FiPlus />
                            Add
                          </ActionButton></span>
                        </div>

                        {participantError && (
                          <div
                            className={styles.inlineError}
                            style={{ marginTop: 8 }}
                          >
                            {participantError}
                          </div>
                        )}

                        <GuidanceNote className={styles.mutedNote}>
                          Employees already added to this project are hidden
                          from the dropdown.
                        </GuidanceNote>
                      </div>
                    </div>
                  </div>
                  </fieldset>
                </form>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ✅ Modal mount */}
      <ImageZoomModal
        open={zoomOpen}
        images={imageNames}
        captions={imageCaptions}
        index={zoomIndex}
        basePath={coverImagePath}
        onClose={closeZoom}
        onChangeIndex={handleZoomChangeIndex}
      />
    </div>
  );
};

export default Project;
