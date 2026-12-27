import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ResultsRegister } from "./Results";
import { indicatorPayload, blankIndicator, measurementError } from "./indicatorApi";
import { ResultSummary } from "./ResultViews";

const page = content => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: content.length ? 1 : 0 });
const response = (data, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(data) });
let indicator, reports, fetcher, rejectWrite;
const writes = () => fetcher.mock.calls.filter(([, o]) => ["POST", "PUT"].includes(o?.method));
beforeEach(() => {
  indicator = { ...blankIndicator(), id: 41, projectId: 2, name: "Households assisted", definition: "Unique households since January", measurementType: "COUNT", unit: "households", periodStart: "2026-01-01", periodEnd: "2026-12-31", targetValue: "500", revision: 3, measurementBasisFrozen: true, today: "2026-09-30", businessTimezone: "Europe/Stockholm", permissions: { canEdit: true, canRecordResult: true, canDelete: true }, summary: { latestResult: null } };
  const basis = { ...indicator, version: 1, targetRevision: 0, indicatorRevision: 0 };
  reports = [{ id: 91, state: "EFFECTIVE", asOfDate: "2026-09-20", value: "320", basis, notes: "Original notes", permissions: { canCorrect: true, canVoid: true, canAddEvidence: true }, evidence: page([]) }];
  rejectWrite = false;
  fetcher = jest.fn(async (url, options) => {
    if (["POST", "PUT"].includes(options?.method)) {
      if (rejectWrite) { indicator = { ...indicator, revision: 4 }; return response({ code: "INDICATOR_STALE", message: "Changed by another user" }, 409); }
      return response(indicator);
    }
    if (url.includes("/documents/project/")) return response([{ id: 42, projectId: 2, isDeleted: false, documentName: "Register.pdf", versionNumber: 1, status: "DRAFT" }]);
    if (url.includes("/evidence?")) return response({ ...page([]), indicatorRevision: indicator.revision });
    if (url.includes("/history?")) return response({ ...page([]), indicatorRevision: indicator.revision });
    if (/\/results\/91$/.test(url)) return response({ result: reports[0], indicatorRevision: indicator.revision });
    if (url.includes("/results?")) return response({ ...page(reports), indicatorRevision: indicator.revision });
    if (/\/41$/.test(url)) return response(indicator);
    return response({ ...page([indicator]), canCreate: true });
  });
});
const mount = () => render(<ResultsRegister projectId={2} authFetch={fetcher} />);
test("first indicator save keeps the same field focused instead of revealing the edit form", async () => {
  const original = Element.prototype.scrollIntoView;
  const scroll = jest.fn();
  Element.prototype.scrollIntoView = scroll;
  try {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Create indicator" }));
    await waitFor(() => expect(scroll).toHaveBeenCalled());
    const field = screen.getByLabelText("Definition and population");
    fireEvent.change(screen.getByLabelText("Indicator name"), { target: { value: "Test indicator" } });
    fireEvent.change(screen.getByLabelText("Unit"), { target: { value: "items" } });
    fireEvent.change(screen.getByLabelText("Target value"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Reporting starts"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("Reporting ends (inclusive)"), { target: { value: "2026-12-31" } });
    field.focus();
    scroll.mockClear();
    fireEvent.change(field, { target: { value: "Distinct test items" } });
    fireEvent.submit(field.closest("form"));
    await screen.findByRole("form", { name: "Edit indicator" });
    expect(screen.getByLabelText("Definition and population")).toBe(field);
    expect(field).toHaveFocus();
    expect(scroll).not.toHaveBeenCalled();
  } finally { Element.prototype.scrollIntoView = original; }
});
async function open() { mount(); fireEvent.click(await screen.findByText(/Open indicator \#41 ·/)); await screen.findByText("Record result"); }
test("opening a indicator replaces its summary and closing restores keyboard focus", async () => {
  await open();
  const opener = /Open indicator #41 /;
  expect(screen.queryByRole("button", { name: opener })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close indicator" }));
  expect(await screen.findByRole("button", { name: opener })).toHaveFocus();
});

test.each([
  ["999999999999999999.999999", "QUANTITY", true], ["0", "COUNT", true], ["1.5", "COUNT", false],
  ["100", "PERCENTAGE", true], ["100.000001", "PERCENTAGE", false], ["1.0000001", "QUANTITY", false],
  ["1000000000000000000", "QUANTITY", false], ["-1", "QUANTITY", false], ["1e2", "QUANTITY", false],
])("validates %s as %s without rounding", (value, type, valid) => expect(!measurementError(value, type)).toBe(valid));
test("frozen payload excludes definition and unknown baseline remains null", () => {
  expect(indicatorPayload({ ...indicator, name: " Updated " }, true)).toEqual({ name: "Updated", notes: null, targetValue: "500" });
  const body = indicatorPayload({ ...indicator, baselineKnown: false });
  expect(body.baselineValue).toBeNull(); expect(body.baselineDate).toBeNull(); expect(body.id).toBeUndefined(); expect(body.permissions).toBeUndefined();
});
test("latest snapshot uses captured target and never sums snapshots", () => {
  render(<ResultSummary unit="households" summary={{ latestResult: { value: "450", asOfDate: "2026-09-25", basis: { targetValue: "500", unit: "households" } }, recordedTargetValue: "500", currentTargetValue: "600", comparisonStatus: "TARGET_CHANGED", recordedBasisTargetMet: false }} />);
  fireEvent.click(screen.getByRole("button", { name: "Show guidance" }));
  expect(screen.getByText("450 households")).toBeInTheDocument(); expect(screen.getByText(/Current target: 600/)).toBeInTheDocument(); expect(screen.queryByText(/770/)).not.toBeInTheDocument(); expect(screen.getByText(/Reports are not added/)).toBeInTheDocument();
});
test("records exact quantities and date strings with explicit evidence", async () => {
  indicator.measurementType = "QUANTITY"; await open(); fireEvent.click(screen.getByText("Record result"));
  fireEvent.change(screen.getByLabelText(/Measured through/), { target: { value: "2026-09-25" } });
  fireEvent.change(screen.getByLabelText(/Reported value/), { target: { value: "9007199254740993.123456" } });
  fireEvent.click(await screen.findByLabelText(/Register.pdf/));
  await waitFor(() => expect(screen.getByText("Save record result")).toBeEnabled()); fireEvent.click(screen.getByText("Save record result"));
  await waitFor(() => expect(writes()).toHaveLength(1));
  expect(JSON.parse(writes()[0][1].body)).toEqual({ expectedRevision: 3, value: "9007199254740993.123456", asOfDate: "2026-09-25", notes: null, documentIds: [42] });
});
test("correction uses captured basis, retains date and explicitly replaces evidence", async () => {
  await open(); await expandReport(); fireEvent.click(screen.getByText(/Correct report \#91 ·/));
  expect(screen.queryByLabelText(/Measured through/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Reported value/), { target: { value: "300" } });
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Deduplicated" } });
  await waitFor(() => expect(screen.getByText("Save correct report")).toBeEnabled()); fireEvent.click(screen.getByText("Save correct report"));
  await waitFor(() => expect(writes()).toHaveLength(1)); expect(writes()[0][0]).toMatch(/91\/correct$/);
  expect(JSON.parse(writes()[0][1].body)).toEqual({ expectedRevision: 3, value: "300", notes: "Original notes", documentIds: [], reason: "Deduplicated" });
});
test("stale response preserves draft and requires explicit review before using fresh revision", async () => {
  rejectWrite = true; await open(); fireEvent.click(screen.getByText("Edit indicator"));
  expect(screen.getByLabelText("Definition and population")).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Target value"), { target: { value: "600" } }); fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "New target" } });

  await screen.findByText("Changed by another user", {}, { timeout: 2500 }); expect(screen.getByLabelText("Target value")).toHaveValue("600"); expect(screen.queryByText("Save edit indicator")).not.toBeInTheDocument(); expect(writes()).toHaveLength(1);
  const review = screen.getByText("I reviewed the refreshed records; enable retry"); await waitFor(() => expect(review).toBeEnabled()); fireEvent.click(review); rejectWrite = false;
  await waitFor(() => expect(writes()).toHaveLength(2), { timeout: 2500 }); expect(JSON.parse(writes()[1][1].body).expectedRevision).toBe(4);
});
test("voided date reuse sends explicit predecessor and new reporting date", async () => {
  reports[0] = { ...reports[0], state: "VOIDED", permissions: {} }; await open(); await expandReport(); fireEvent.click(screen.getByText("Report again for this date"));
  expect(screen.getByLabelText(/Measured through/)).toHaveValue("2026-09-20");
  fireEvent.change(screen.getByLabelText(/Reported value/), { target: { value: "310" } }); fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Fresh assessment" } });
  await waitFor(() => expect(screen.getByText("Save report again for voided date")).toBeEnabled()); fireEvent.click(screen.getByText("Save report again for voided date"));
  await waitFor(() => expect(writes()).toHaveLength(1)); expect(JSON.parse(writes()[0][1].body)).toMatchObject({ replacesVoidedResultId: 91, asOfDate: "2026-09-20", value: "310", reason: "Fresh assessment" });
});
test("reader sees retained reports but no mutation controls", async () => {
  indicator.permissions = {}; reports[0].permissions = {}; mount(); fireEvent.click(await screen.findByText(/Open indicator \#41 ·/));
  await screen.findByText(/Report #91 · effective/); await expandReport(); expect(screen.queryByText("Record result")).not.toBeInTheDocument(); expect(screen.queryByText("Edit indicator")).not.toBeInTheDocument(); expect(screen.queryByText(/Correct report \#91 ·/)).not.toBeInTheDocument();
});
test("shows empty evidence inline without toggles or single-page controls", async () => {
  await open();
  const region = within(await screen.findByRole("region", { name: "Evidence for report 91" }));
  expect(region.getByText("No evidence linked.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^(Show|Hide|Next|Previous) evidence/ })).not.toBeInTheDocument();
});

test("evidence pages expose retained associations beyond first page", async () => {
  const normal = fetcher.getMockImplementation(); fetcher.mockImplementation((url, options) => url.includes("/evidence?") ? Promise.resolve(response({ ...page([{ id: url.includes("page=1") ? 22 : 1, documentId: 42, capturedName: url.includes("page=1") ? "Older evidence" : "First evidence", versionNumber: 1, associationActive: false, availability: "DOCUMENT_DELETED", permissions: {} }]), totalElements: 21, totalPages: 2 })) : normal(url, options));
  reports[0].evidence = { ...page([{ id: 1, documentId: 42, capturedName: "First evidence", versionNumber: 1, associationActive: true, availability: "AVAILABLE", permissions: {} }]), totalElements: 21, totalPages: 2 };
  await open();
  await screen.findByText(/First evidence/);
  expect(fetcher.mock.calls.some(([url]) => url.includes("/evidence?"))).toBe(false);
  fireEvent.click(screen.getByText("Next evidence")); await screen.findByText(/Older evidence/);
  expect(within(screen.getByRole("region", { name: "Evidence for report 91" })).getByText(/Download version/)).toBeDisabled();
});
test("new indicator keeps unknown baseline and exact target without server-owned fields", async () => {
  mount(); fireEvent.click(await screen.findByText("Create indicator"));
  fireEvent.change(screen.getByLabelText("Indicator name"), { target: { value: "New measure" } });
  fireEvent.change(screen.getByLabelText("Definition and population"), { target: { value: "Distinct people" } });
  fireEvent.change(screen.getByLabelText("Unit"), { target: { value: "people" } });
  fireEvent.change(screen.getByLabelText("Reporting starts"), { target: { value: "2026-01-01" } });
  fireEvent.change(screen.getByLabelText("Reporting ends (inclusive)"), { target: { value: "2026-12-31" } });
  fireEvent.change(screen.getByLabelText("Target value"), { target: { value: "9007199254740993" } });
  await waitFor(() => expect(writes()).toHaveLength(1), { timeout: 2500 });
  expect(JSON.parse(writes()[0][1].body)).toEqual({ name: "New measure", definition: "Distinct people", measurementType: "COUNT", unit: "people", direction: "HIGHER_IS_BETTER", periodStart: "2026-01-01", periodEnd: "2026-12-31", baselineKnown: false, baselineValue: null, baselineDate: null, targetValue: "9007199254740993", notes: null });
});
test("occupied date exposes existing entry without automatically correcting it", async () => {
  const normal = fetcher.getMockImplementation(); fetcher.mockImplementation((url, options) => options?.method === "POST" ? Promise.resolve(response({ code: "RESULT_DATE_OCCUPIED", message: "Date occupied", existingResultId: 91 }, 409)) : normal(url, options));
  await open(); fireEvent.click(screen.getByText("Record result")); fireEvent.change(screen.getByLabelText(/Reported value/), { target: { value: "330" } }); fireEvent.change(screen.getByLabelText(/Measured through/), { target: { value: "2026-09-20" } });
  await waitFor(() => expect(screen.getByText("Save record result")).toBeEnabled()); fireEvent.click(screen.getByText("Save record result"));
  await screen.findByText("Existing report for this date"); await screen.findByText(/Cancel the retained new-report draft/); expect(writes()).toHaveLength(1); expect(screen.getByLabelText(/Reported value/)).toHaveValue("330"); expect(screen.getByText("Save record result")).toBeDisabled();
});
test("permission loss after conflict blocks explicit retry", async () => {
  const normal = fetcher.getMockImplementation(); fetcher.mockImplementation((url, options) => { if (options?.method === "PUT") { indicator.permissions = {}; return Promise.resolve(response({ message: "Access changed" }, 403)); } return normal(url, options); });
  await open(); fireEvent.click(screen.getByText("Edit indicator")); fireEvent.change(screen.getByLabelText("Target value"), { target: { value: "600" } }); fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Reviewed" } });
   await screen.findByText("Access changed", {}, { timeout: 2500 });
  expect(screen.getByText("I reviewed the refreshed records; enable retry")).toBeDisabled(); expect(screen.queryByText("Save edit indicator")).not.toBeInTheDocument(); expect(screen.getByRole("button", { name: "Close editor" })).toBeEnabled();
});

test("opening an indicator does not save; edits wait for a reason and remain open after saving", async () => {
  await open(); fireEvent.click(screen.getByText("Edit indicator"));
  expect(screen.queryByText("All changes saved.")).not.toBeInTheDocument();
  expect(screen.queryByText("Refresh results")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Target value"), { target: { value: "600" } });
  await new Promise(resolve => setTimeout(resolve, 1100)); expect(writes()).toHaveLength(0);
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Revised plan" } });
  await waitFor(() => expect(writes()).toHaveLength(1), { timeout: 2500 });
  await waitFor(() => expect(screen.getByLabelText("Reason")).toHaveValue("Revised plan"));
  expect(screen.getByLabelText("Target value")).toHaveValue("600");
  expect(screen.getByLabelText("Reason")).toHaveValue("Revised plan");
  expect(screen.getByText("Close editor")).toBeEnabled();
});
test("new indicator switches to updating the saved ID instead of creating again", async () => {
  const normal = fetcher.getMockImplementation();
  fetcher.mockImplementation((url, options) => {
    if (["POST", "PUT"].includes(options?.method)) {
      indicator = { ...indicator, ...JSON.parse(options.body), revision: indicator.revision + 1, measurementBasisFrozen: false };
      return Promise.resolve(response(indicator));
    }
    return normal(url, options);
  });
  mount(); fireEvent.click(await screen.findByText("Create indicator"));
  for (const [label, value] of [["Indicator name", "New measure"], ["Definition and population", "Distinct people"], ["Unit", "people"], ["Reporting starts", "2026-01-01"], ["Reporting ends (inclusive)", "2026-12-31"], ["Target value", "100"]]) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  await screen.findByRole("heading", { name: "Edit indicator" }, { timeout: 2500 });
  fireEvent.change(screen.getByLabelText("Notes (optional)"), { target: { value: "Additional detail" } });
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Clarification" } });
  await waitFor(() => expect(writes()).toHaveLength(2), { timeout: 2500 });
  expect(writes()[0][1].method).toBe("POST");
  expect(writes()[1][1].method).toBe("PUT");
  expect(writes()[1][0]).toMatch(/indicators\/41$/);
  expect(JSON.parse(writes()[1][1].body).expectedRevision).toBe(4);
});

test("a failed read offers retry without a permanent refresh button", async () => {
  fetcher.mockResolvedValueOnce(response({ message: "Temporarily unavailable" }, 503));
  mount(); fireEvent.click(await screen.findByText("Retry"));
  await screen.findByText(/Open indicator \#41 ·/);
  expect(screen.queryByText("Refresh results")).not.toBeInTheDocument();
  expect(writes()).toHaveLength(0);
});


test("first correction click opens and scrolls during focus refresh, but cannot save until reads settle", async () => {
  await open();
  await expandReport();
  await waitFor(() => expect(screen.getByText(/Correct report \#91 ·/)).toBeEnabled());
  const normal = fetcher.getMockImplementation();
  const pendingReads = [];
  fetcher.mockImplementation((url, options) => new Promise(resolve => pendingReads.push(() => resolve(normal(url, options)))));
  const originalScroll = HTMLElement.prototype.scrollIntoView;
  const scroll = jest.fn();
  HTMLElement.prototype.scrollIntoView = scroll;
  try {
    fireEvent(window, new Event("focus"));
    expect(screen.getByText(/Correct report \#91 ·/)).toBeEnabled();
    fireEvent.click(screen.getByText(/Correct report \#91 ·/));
    const form = screen.getByRole("form", { name: "Correct report" });
    expect(form).toBeInTheDocument();
    await waitFor(() => expect(scroll.mock.instances).toContain(form));
    expect(screen.getByLabelText("Reason")).toHaveFocus();
    expect(screen.getByText("Save correct report")).toBeDisabled();
    expect(writes()).toHaveLength(0);
    pendingReads.forEach(resolve => resolve());
    await waitFor(() => expect(screen.getByText("Save correct report")).toBeEnabled());
  } finally {
    HTMLElement.prototype.scrollIntoView = originalScroll;
  }
});

async function expandReport() {
  fireEvent.click(await screen.findByRole("button", { name: /^Expand result report #91 / }));
}

test("reports expand independently and keep linked evidence visible when collapsed", async () => {
  reports.push({ ...reports[0], id: 92, asOfDate: "2026-09-21", notes: "Later notes" });
  reports[0].evidence = page([{ id: 4, documentId: 42, capturedName: "Register.pdf", versionNumber: 2,
    associationActive: true, availability: "AVAILABLE", permissions: {} }]);
  await open();
  expect(await screen.findByText(/Register.pdf/)).toBeVisible();
  expect(screen.queryByText("Original notes")).not.toBeInTheDocument();
  await expandReport();
  expect(screen.getByText("Original notes")).toBeVisible();
  expect(screen.getByRole("button", { name: /^Expand result report #92 / })).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(screen.getByRole("button", { name: /^Collapse result report #91 / }));
  expect(screen.getByText("Original notes")).not.toBeVisible();
  expect(screen.getByText(/Register.pdf/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Close indicator" })).toBeVisible();
  expect(writes()).toHaveLength(0);
});
