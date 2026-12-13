import { BrowserRouter } from "react-router-dom";
jest.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: { id: 1 } }) }));
jest.mock("../../../components/ReviewAttribution/ReviewAttribution", () => ({ FinancialReviewAttribution: () => null }));
import { fireEvent, render, screen } from "@testing-library/react";
import PaymentOrder from "./PaymentOrder";
jest.mock("../../../components/RecordHistory/RecordHistory", () => () => null);
const props = {
  po: { id: 106, transactionId: 47, paymentOrderDescription: "Demo payment", amount: "123.45", amountSummary: {status:"CONSISTENT",source:"CURRENT_BUDGET_CONFIGURATION",currency:{id:1,name:"SEK"}}, lifecycleStatus: "DRAFT" },
  transactions: [{ id: 47 }], visibleCols: Array(8).fill(true),
  onSave: jest.fn(), onChange: jest.fn(), onCancel: jest.fn(), canEdit: true, canDelete: true,
};
test.each([true, false])("returns open independently of outgoing payments (compact %s)", async compact => {
  const original = global.fetch;
  const totals = { status: "AVAILABLE", recordedCount: 1, totalsByCurrency: [
    { recordedLabel: "SEK", grossPaid: "100.000000", returnedFromRecipient: "25.000000", netPaid: "75.000000" },
  ] };
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, text: async () => JSON.stringify({
    content: [{ id: 8, organization: { name: "Clearwell" }, returns: totals, amount: "100", paidDate: "2026-12-12" }],
    totalElements: 1, summary: { returns: totals }, eligibility: {},
  }) }));
  try {
    render(<BrowserRouter><PaymentOrder {...props} compact={compact} /></BrowserRouter>);
    expect(global.fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(/Details & activity/));
    expect(await screen.findByText("75 SEK")).toBeInTheDocument();
    expect(screen.getByText("Outgoing payments")).toBeInTheDocument();
    expect(screen.getByText("Supporting evidence and history")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Recipient returns"));
    expect(await screen.findByText(/Payment #8 · Clearwell/)).toBeVisible();
    expect(screen.queryByText("Payment action availability")).not.toBeInTheDocument();
  } finally { global.fetch = original; }
});

test("compact edit requires Save and preserves values when resizing", () => {
  const onSave = jest.fn();
  const { rerender } = render(<PaymentOrder {...props} compact isEditing onSave={onSave} />);
  fireEvent.blur(screen.getByRole("textbox", { name: "Description" }));
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.getByText("123.45")).toBeInTheDocument();
  expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(onSave).toHaveBeenCalledTimes(1);
  rerender(<PaymentOrder {...props} isEditing onSave={onSave} />);
  expect(screen.getByRole("textbox", { name: "Description" })).toHaveValue("Demo payment");
  fireEvent.blur(screen.getByRole("textbox", { name: "Description" }));
  expect(onSave).toHaveBeenCalledTimes(2);
  rerender(<PaymentOrder {...props} compact isEditing saving />);
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(screen.getByRole("textbox", { name: "Description" })).toBeDisabled();
});
test("Booked order remains selectable and readable but cannot mutate", () => {
  const onSelectChange = jest.fn();
  render(<PaymentOrder {...props} compact locked canSubmitLifecycle onSelectChange={onSelectChange} />);
  expect(screen.getByRole("button", { name: "Edit" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Delete payment order" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /Submit payment order/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Show lines" })).toBeEnabled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Select payment order 106" }));
  expect(onSelectChange).toHaveBeenCalledWith(106, true);
});
test("compact viewer has no mutation controls", () => {
  render(<PaymentOrder {...props} compact canEdit={false} canDelete={false} />);
  expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete payment order" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Show lines" })).toBeEnabled();
});
