import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ProjectContext } from "../../context/ProjectContext";
import CloseoutReview from "./CloseoutReview";
import { CloseoutDestination, reviewLink, useReviewTarget } from "./CloseoutNavigation";
import { reviewRecords } from "./reviewRecords";

const reply = body => ({ ok: true, text: async () => JSON.stringify(body) });
const page = (content, totalPages = 1) => reply({ content, totalPages });
const warning = code => ({ code, message: code, count: 1 });
const data = {
  acceptance: { status: "NOT_RECORDED" },
  issues: [warning("FINAL_REPORT_DECISION_REQUIRED")],
  readiness: {
    coverage: { financial: { status: "COMPLETE" }, risks: "COMPLETE", followUps: "COMPLETE", checklist: "COMPLETE" },
    warnings: [warning("PAYMENT_COMPARISON_UNAVAILABLE"), warning("PAYMENT_RECIPIENT_UNAVAILABLE")]
  }
};
test("one order with two warnings has one targeted link and keeps restricted diagnostics private", async () => {
  const request = jest.fn(async url => {
    if (url.includes("payment-orders/project/7")) return reply([{ id: 21, paymentOrderDescription: "Repair materials" }]);
    if (url.includes("page=0")) return page([
      { recordType: "PAYMENT", recordId: 99, coverage: "RESTRICTED_OR_UNAVAILABLE", recordName: "Secret" },
      { recordType: "PAYMENT", recordId: 20, coverage: "COMPLETE", status: "RECIPIENT_FULLY_PAID" }
    ], 2);
    return page([{ recordType: "PAYMENT", recordId: 21, coverage: "COMPLETE", status: "COMPARISON_UNAVAILABLE",
      issueCodes: ["RECIPIENT_UNAVAILABLE"], summary: { orderCommitment: "1000.000", paidTotal: "0.00", currentOrderConfiguration: { currency: { name: "SEK" } } } }], 2);
  });
  render(<MemoryRouter><CloseoutReview projectId={7} data={data} authFetch={request} /></MemoryRouter>);
  expect(screen.getByText("Required before closure")).toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Payment orders"));
  expect(await screen.findByText("Repair materials")).toBeVisible();
  expect(screen.getByText(/Committed 1000 · Paid 0 · Current currency SEK/)).toBeVisible();
  expect(screen.getAllByRole("link", { name: /View payment order/ })).toHaveLength(1);
  expect(screen.getByRole("link", { name: /View payment order/ })).toHaveAttribute("href", "/payments?closeoutProject=7&record=21&page=0");
  expect(screen.queryByText(/Secret|#99|#20/)).toBeNull();
});
test("open work links use the same page as the full project register", async () => {
  const request = async url => url.includes("page=0") ? page([{ id: 4, status: "DONE" }], 2)
    : page([{ id: 5, title: "Check repairs", status: "OPEN", dueBucket: "OVERDUE" }], 2);
  const rows = await reviewRecords("follow-ups", 7, request);
  expect(rows).toEqual([expect.objectContaining({ id: 5, title: "Check repairs", page: 1, reason: "Open · Overdue" })]);
});
test("checklist includes unavailable linked evidence even on a settled item", async () => {
  const rows = await reviewRecords("documents", 7, async () => reply({ items: [
    { itemKey: "REPORT", label: "Report", state: "EVIDENCE_RECORDED", evidence: [{ downloadEligible: false }] },
    { itemKey: "AUDIT", state: "NOT_APPLICABLE" }
  ] }));
  expect(rows.map(row => row.id)).toEqual(["REPORT"]);
});
function Target() {
  const target = useReviewTarget();
  return <p>{target?.record || "No target"}</p>;
}
test("a link is scoped to the current project and offers a route back to its category", () => {
  const tree = selectedProjectId => <ProjectContext.Provider value={{ selectedProjectId }}>
    <MemoryRouter initialEntries={[reviewLink("/risks", 7, 42)]}><CloseoutDestination><Target /></CloseoutDestination></MemoryRouter>
  </ProjectContext.Provider>;
  const view = render(tree(8));
  expect(screen.getByText("No target")).toBeInTheDocument();
  expect(screen.queryByRole("link")).toBeNull();
  view.rerender(tree(7));
  expect(screen.getByText("42")).toBeInTheDocument();
  expect(screen.getByRole("link")).toHaveAttribute("href", reviewLink("/project", 7, "risks"));
});
