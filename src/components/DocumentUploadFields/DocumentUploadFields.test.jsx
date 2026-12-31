import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import DocumentUploadFields, { emptyMetadata, missingMetadata, appendMetadata } from "./DocumentUploadFields";

const categories = [{ id: "FINANCE", label: "Finance" }, { id: "UNCATEGORIZED", label: "Uncategorized" }];
const complete = { ...emptyMetadata("FINANCE"), status: "FINAL", documentDate: "2024-02-29" };

test("only active, classified categories and real calendar dates are accepted", () => {
  expect(emptyMetadata("UNCATEGORIZED").category).toBe("");
  expect(missingMetadata(complete, categories)).toHaveLength(0);
  for (const patch of [{ status: "" }, { category: "UNCATEGORIZED" }, { category: "OTHER" },
    { documentDate: "2026-02-29" }, { unknown: true, dateReason: "  " }, { unknown: true, dateReason: "x".repeat(1001) }]) {
    expect(missingMetadata({ ...complete, ...patch }, categories)).toHaveLength(1);
  }
});

test("toggling unknown submits only the selected alternative and restores a typed date", () => {
  let current;
  function Form() {
    const [value, setValue] = useState(complete);
    current = value;
    return <DocumentUploadFields value={value} onChange={setValue} categories={categories} />;
  }
  render(<Form />);
  const toggle = screen.getByLabelText("Document date unknown");
  fireEvent.click(toggle);
  expect(screen.getByLabelText("Document date")).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("explanation");
  fireEvent.change(screen.getByLabelText(/Why is/), { target: { value: " Undated copy " } });
  const undated = new FormData();
  appendMetadata(undated, current);
  expect(undated.get("documentDateUnknownReason")).toBe("Undated copy");
  expect(undated.has("documentDate")).toBe(false);
  fireEvent.click(toggle);
  expect(screen.getByLabelText("Document date *")).toHaveValue("2024-02-29");
  const dated = new FormData();
  appendMetadata(dated, current);
  expect(dated.has("documentDateUnknownReason")).toBe(false);
  expect(dated.get("documentDate")).toBe("2024-02-29");
});
