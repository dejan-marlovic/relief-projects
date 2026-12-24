import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ExcelJS from "exceljs";
import Transactions from "./Transactions";
import { ProjectContext } from "../../context/ProjectContext";
jest.mock("../../context/AuthContext", () => ({ useAuth: () => ({ hasRole: () => false, hasAnyRole: () => false }) }));
jest.mock("../../hooks/useMediaQuery", () => () => false);
jest.setTimeout(30000);
jest.mock("exceljs", () => ({ Workbook: jest.fn() }));
test("export keeps exact funding and allocation values, current currency and no mixed grand totals or retired share columns", async () => {
  let serialized;
  ExcelJS.Workbook.mockImplementation(() => {
    const workbook = new (jest.requireActual("exceljs").Workbook)();
    const write = workbook.xlsx.writeBuffer.bind(workbook.xlsx);
    workbook.xlsx.writeBuffer = async () => { serialized = await write(); return serialized; };
    return workbook;
  });
  URL.createObjectURL = jest.fn(() => "blob:test"); URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const transactions = [
    { id: 31, lifecycleStatus: "APPROVED", projectId: 2, budgetId: 8, appliedForAmount: "9999999999999999999.999", approvedAmount: "90.000", fundingCurrency: { source: "CURRENT_BUDGET_CONFIGURATION", availability: "AVAILABLE", currency: { id: 3, name: "SEK" } } },
    { id: 32, projectId: 2, budgetId: 9, appliedForAmount: null, approvedAmount: "12.125", fundingCurrency: { source: "CURRENT_BUDGET_CONFIGURATION", availability: "CURRENCY_UNAVAILABLE", currency: null } },
  ];
  global.fetch = jest.fn(async url => ({ ok: true, json: async () => {
    if (url.endsWith("/projects/2")) return { projectCode: "RB/26" };
    if (url.includes("/audit-events?")) return { content: [{ entityType: "TRANSACTION", entityId: 31, action: "APPROVE", previousState: "SUBMITTED", newState: "APPROVED", performedByDisplay: "Reviewer" }] };
    if (url.includes("/payment-orders/project/")) return [{ id: 5, transactionId: 31 }, { id: 6, transactionId: 80 }];
    if (url.includes("/payment-order-lines/")) return url.endsWith("/5") ? [{transactionId: 32}] : [];
    if (url.includes("/payment-orders/5/payments?")) return { summary: { orderRemaining: "0", returns: { totalsByCurrency: [{ recordedLabel: "SEK", grossPaid: "100", returnedFromRecipient: "25", netPaid: "75" }] } } };
    if (url.includes("/funding-receipts?")) return { summary: { returns: { grossReceived: "100", returnedToFinancier: "25", netRetained: "75" } } };
    if (url.includes("/cost-allocations/")) return [{ id: 81, costDetailId: 7, plannedAmount: "90.000001" }];
    return url.includes("/transactions/project/") ? transactions : [];
  }}));
  render(<MemoryRouter><ProjectContext.Provider value={{ selectedProjectId: 2, projects: [{ id: 2, projectName: "Demo" }] }}><Transactions /></ProjectContext.Provider></MemoryRouter>);
  fireEvent.click(await screen.findByRole("checkbox", { name: "Select transaction 31" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Select transaction 32" }));
  fireEvent.click(screen.getByRole("button", { name: "Export selected (2)" }));
  await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled(), { timeout: 10000 });
  const sheet = ExcelJS.Workbook.mock.results[0].value.worksheets[0];
  expect(sheet.getRow(4).values.join(" ")).not.toMatch(/share/i);
  expect(sheet.columnCount).toBe(11);
  const rows = sheet.getRows(1, sheet.rowCount);
  const first = rows.find((row) => row.getCell(1).value === 31);
  expect(first.getCell(7).value).toBe("9999999999999999999.999");
  expect(first.getCell(8).numFmt).toBe("#,##0.000###");
  expect(first.getCell(6).value).toBe("APPROVED");
  expect(first.getCell(11).value).toBe("Reviewer");
  expect(sheet.getCell("A2").value).toContain("RB/26");
  expect(click.mock.instances[0].download).toContain("_RB_26_Project-transactions_2_selected.xlsx");
  const [, receipts, orders] = ExcelJS.Workbook.mock.results[0].value.worksheets;
  expect(receipts.getRow(5).values.slice(7,10)).toEqual([100,25,75]);
  expect(orders.rowCount).toBe(5);
  expect(orders.getCell("B5").value).toBe("31, 32");
  expect(orders.getRow(5).values.slice(9,12)).toEqual([100,25,75]);
  expect(first.getCell(4).value).toContain("Current currency: SEK");
  expect(rows.find((row) => row.getCell(1).value === 32).getCell(7).value).toBe("Unavailable");
  expect(rows.some((row) => String(row.getCell(9).value).includes("Remaining for allocation: -0.000001"))).toBe(true);
  expect(rows.some((row) => row.getCell(1).value === "GRAND TOTAL — TRANSACTION ALLOCATIONS")).toBe(false);
  expect(rows.some((row) => String(row.getCell(1).value).includes("Cross-transaction totals omitted"))).toBe(true);
  click.mockRestore();
  const Workbook = jest.requireActual("exceljs").Workbook;

  const saved = new Workbook();
  await saved.xlsx.load(serialized);
  expect(saved.worksheets[1].getCell("I5").value).toBe(75);
  expect(saved.worksheets[2].getCell("K5").value).toBe(75);
});
