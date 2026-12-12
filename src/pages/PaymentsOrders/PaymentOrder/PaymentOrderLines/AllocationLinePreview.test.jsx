import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AllocationLinePreview from "./AllocationLinePreview";
import { jsonResponse } from "../../../../testUtils/authTestUtils";
import { BASE_URL } from "../../../../config/api";

const suggestions = [
  { transactionId: 2, costDetailId: 4, allocatedAmount: "100", committedAmount: "40", amount: "60" },
  { transactionId: 2, costDetailId: 5, allocatedAmount: "20", committedAmount: "0", amount: "20" },
];
function setup() {
  const saved = jest.fn();
  render(<AllocationLinePreview order={{ id: 7, transactionId: 2 }} transactions={[{ id: 2 }]} organizations={[{ id: 3, name: "Partner" }]} costDetails={[{ costDetailId: 4, costDescription: "Materials" }, { costDetailId: 5, costDescription: "Support" }]} headers={{}} onActiveChange={jest.fn()} onSaved={saved} />);
  fireEvent.click(screen.getByRole("button", { name: "Fill from allocations" }));
  fireEvent.click(screen.getByRole("button", { name: "Load remaining allocations" }));
  return saved;
}
test("previews without writes and saves only selected adjusted lines with exact amounts", async () => {
  global.fetch = jest.fn((url, options = {}) => jsonResponse(options.method ? { id: 10 } : suggestions));
  const saved = setup();
  await screen.findByLabelText("Amount — Materials");
  expect(fetch.mock.calls[0][0]).toBe(`${BASE_URL}/api/cost-allocations/transaction/2/payment-line-suggestions`);
  expect(fetch.mock.calls.every(([, options]) => !options.method)).toBe(true);
  fireEvent.change(screen.getByLabelText("Organization to be paid"), { target: { value: "3" } });
  fireEvent.change(screen.getByLabelText("Amount — Materials"), { target: { value: "25.123456" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Support" }));
  fireEvent.click(screen.getByRole("button", { name: "Add selected lines" }));
  await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
  const writes = fetch.mock.calls.filter(([, options]) => options.method);
  expect(writes).toHaveLength(1);
  expect(writes[0][0]).toBe(`${BASE_URL}/api/payment-order-lines`);
  expect(JSON.parse(writes[0][1].body)).toMatchObject({ paymentOrderId: 7, transactionId: 2, organizationId: 3, costDetailId: 4, amount: "25.123456" });
});
test("an interrupted batch keeps unconfirmed rows and blocks blind resubmission", async () => {
  let posts = 0;
  global.fetch = jest.fn((url, options = {}) => options.method ? (++posts === 1 ? jsonResponse({ id: 10 }) : Promise.reject(new Error("Connection interrupted"))) : jsonResponse(suggestions));
  setup();
  await screen.findByLabelText("Amount — Materials");
  fireEvent.change(screen.getByLabelText("Organization to be paid"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Add selected lines" }));
  await screen.findByText(/1 line\(s\) confirmed saved/);
  expect(screen.queryByLabelText("Amount — Materials")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Amount — Support")).toHaveValue(20);
  expect(screen.getByRole("button", { name: "Add selected lines" })).toBeDisabled();
});
test("does not replace unknown allocation data with a zero balance", async () => {
  global.fetch = jest.fn(() => jsonResponse({ message: "Unavailable" }, 500));
  setup();
  expect(await screen.findByRole("alert")).toHaveTextContent("Unavailable");
  expect(screen.getByRole("button", { name: "Add selected lines" })).toBeDisabled();
});
