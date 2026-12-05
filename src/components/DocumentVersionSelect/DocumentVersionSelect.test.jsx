import React from "react";
import { render, screen } from "@testing-library/react";
import DocumentVersionSelect from "./DocumentVersionSelect";

const documents = [{ id: 1, documentName: "Plan", versionNumber: 1, status: "DRAFT", isCurrent: false }, { id: 2, documentName: "Plan", versionNumber: 2, status: "FINAL", isCurrent: true }];
test("retains exact selected version and project context without selecting a replacement", () => {
  const onChange = jest.fn();
  const { rerender } = render(<label>Evidence<DocumentVersionSelect documents={documents} value="1" onChange={onChange} getContext={() => "Riverbend"}><option value="">Select version</option></DocumentVersionSelect></label>);
  expect(screen.getByLabelText("Evidence")).toHaveValue("1");
  expect(screen.getByRole("option", { name: /Version 1.*Historical.*Riverbend/ })).toBeInTheDocument();
  rerender(<label>Evidence<DocumentVersionSelect documents={[documents[1]]} value="1" onChange={onChange}><option value="">Select version</option></DocumentVersionSelect></label>);
  expect(onChange).not.toHaveBeenCalled();
});

test("preserves native multi-selection and disabled state", () => {
  const onChange = jest.fn();
  render(<label>Evidence<DocumentVersionSelect documents={documents} multiple value={["1"]} onChange={onChange} disabled /></label>);
  expect(screen.getByLabelText("Evidence")).toBeDisabled();
  expect(screen.getByLabelText("Evidence")).toHaveValue(["1"]);
});
