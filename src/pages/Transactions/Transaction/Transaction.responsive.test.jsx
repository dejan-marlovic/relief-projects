jest.mock("../../../components/ReviewAttribution/ReviewAttribution", () => ({ FinancialReviewAttribution: () => null }));
import { fireEvent, render, screen } from "@testing-library/react";
import Transaction from "./Transaction";
import { BrowserRouter } from "react-router-dom";
jest.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: { id: 1 } }) }));
jest.mock("../../../components/RecordHistory/RecordHistory", () => () => null);
jest.mock("./TransactionAllocations/TransactionAllocations", () => () => <div>Allocation panel</div>);
const props = {
  tx: { id: 47, organizationId: 2, lifecycleStatus: "DRAFT", appliedForAmount: 100 },
  organizations: [{ id: 2, name: "Relief partner" }], visibleCols: Array(14).fill(true),
  onSave: jest.fn(), onCancel: jest.fn(), onChange: jest.fn(), canEdit: true,
};
test.each([true, false])("financier returns are independent of receipts (compact %s)", async compact => {
  const original = global.fetch;
  const totals = { status: "AVAILABLE", recordedCount: 1, totalsByCurrency: [
    { recordedLabel: "SEK", grossReceived: "100.000000", returnedToFinancier: "15.000000", netRetained: "85.000000" },
  ] };
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, text: async () => JSON.stringify({
    content: [{ id: 8, financier: { name: "Northlight" }, returns: totals, amount: "100", receivedDate: "2026-12-12" }],
    totalElements: 1, summary: { returns: totals }, eligibility: {},
  }) }));
  try {
    render(<BrowserRouter><Transaction {...props} compact={compact} /></BrowserRouter>);
    fireEvent.click(screen.getByText(/Details & activity/));
    expect(await screen.findByText("85 SEK")).toBeVisible();
    expect(screen.getByText("Funding receipts")).toBeVisible();
    fireEvent.click(screen.getByText("Returns to financier"));
    expect(await screen.findByText(/Receipt #8 · Northlight/)).toBeVisible();
    expect(screen.queryByText("Record funding receipt")).not.toBeInTheDocument();
  } finally { global.fetch = original; }
});

test("compact editor requires Save and keeps values when resizing", () => {
  const onSave = jest.fn();
  const { rerender } = render(<Transaction {...props} onSave={onSave} compact isEditing />);
  fireEvent.blur(screen.getAllByRole("spinbutton")[0]);
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(onSave).toHaveBeenCalledTimes(1);
  rerender(<Transaction {...props} onSave={onSave} isEditing />);
  expect(screen.getAllByRole("spinbutton")[0]).toHaveValue(100);
  fireEvent.blur(screen.getAllByRole("spinbutton")[0]);
  expect(onSave).toHaveBeenCalledTimes(2);
  rerender(<Transaction {...props} compact isEditing saving />);
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(screen.getAllByRole("spinbutton")[0]).toBeDisabled();
});
test("compact viewer keeps selection and allocations without mutation actions", () => {
  const onSelectChange = jest.fn();
  render(<Transaction {...props} canEdit={false} compact expanded onSelectChange={onSelectChange} />);
  expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Submit transaction/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "Select transaction 47" }));
  expect(onSelectChange).toHaveBeenCalledWith(47, true);
  expect(screen.getByText("Allocation panel")).toBeInTheDocument();
});
test("an active compact edit blocks other lifecycle and mutation actions", () => {
  render(<Transaction {...props} compact editingLocked canDelete canSubmitLifecycle />);
  expect(screen.getByRole("button", { name: "Edit" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  expect(screen.getByRole("button", { name: /Submit transaction/ })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Show allocations" })).toBeDisabled();
});
test("funding edits preserve exact input strings and show observed currency", () => {
  const onChange = jest.fn();
  render(<Transaction {...props} onChange={onChange} compact isEditing tx={{ ...props.tx, fundingCurrency: { source: "CURRENT_BUDGET_CONFIGURATION", availability: "AVAILABLE", currency: { id: 3, name: "SEK" } } }} />);
  fireEvent.change(screen.getByLabelText("Requested funding"), { target: { value: "9999999999999999999.999" } });
  expect(onChange).toHaveBeenCalledWith("appliedForAmount", "9999999999999999999.999");
  expect(screen.getByLabelText("Requested funding")).toHaveAttribute("step", "any");
  expect(screen.getByText("SEK")).toBeInTheDocument();
});
