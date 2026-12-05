import { render, screen } from "@testing-library/react";
import RecordedDetails from "./RecordedDetails";

test("groups nested recorded fields without changing literal values or precision", () => {
  const { container } = render(<RecordedDetails value={{ version: 1, fields: { actualDepartureDate: "2026-12-01", amount: "9007199254740993.001", materialDifferences: false, note: "<script>literal</script>\nSecond line", missing: null }, evidence: [] }} />);
  expect(screen.getByText("Actual Departure Date", { exact: false })).toBeInTheDocument();
  expect(screen.getByText("9007199254740993.001")).toBeInTheDocument();
  expect(screen.getByText("false")).toBeInTheDocument();
  expect(screen.getByText("Not set")).toBeInTheDocument();
  expect(screen.getByText("None")).toBeInTheDocument();
  expect(container.textContent).toContain("<script>literal</script>\nSecond line");
  expect(container.querySelector("script")).toBeNull();
  expect(container.querySelectorAll("[data-recorded-group]")).toHaveLength(2);
  expect(screen.queryByText("Version")).not.toBeInTheDocument();
});

test("keeps captured document names and exact version numbers in separate entries", () => {
  render(<RecordedDetails value={{ evidence: [{ documentId: 51, capturedName: "Original.pdf", versionNumber: 1 }, { documentId: 53, capturedName: "Second.pdf", versionNumber: 2 }] }} />);
  expect(screen.getByText(/Original.pdf · Reference 51/)).toBeInTheDocument();
  expect(screen.getByText(/Second.pdf · Reference 53/)).toBeInTheDocument();
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
});
