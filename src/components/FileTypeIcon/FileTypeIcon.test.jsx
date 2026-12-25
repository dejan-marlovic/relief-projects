import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import FileTypeIcon from "./FileTypeIcon";
import DocumentLabel from "../DocumentLabel/DocumentLabel";
import DocumentVersionSelect from "../DocumentVersionSelect/DocumentVersionSelect";

test.each([
  ["Report.final.PDF", undefined, "pdf"],
  ["Report", "application/pdf; charset=utf-8", "pdf"],
  ["Photo.jpg", "application/pdf", "pdf"],
  ["Plan.DOCX", "application/octet-stream", "word"],
  ["Costs.csv", "text/plain", "spreadsheet"],
  ["Costs.xlsx", "", "spreadsheet"],
  ["Meeting.pptx", undefined, "presentation"],
  ["Photo", "image/png", "image"],
  ["Evidence.tar.gz", undefined, "archive"],
  ["Notes.txt", undefined, "text"],
  ["Interview", "audio/mpeg", "audio"],
  ["Visit.mp4", undefined, "video"],
  ["Report.pdf.exe", undefined, "unknown"],
  [undefined, undefined, "unknown"],
])("shows the file type for %s with MIME %s", (fileName, mimeType, kind) => {
  const { container } = render(<FileTypeIcon fileName={fileName} mimeType={mimeType} />);
  expect(container.firstChild).toHaveAttribute("data-file-type", kind);
  expect(container.firstChild).toHaveAttribute("aria-hidden", "true");
});

test("keeps the original name and version accessible with one icon", () => {
  const { container } = render(<button><DocumentLabel>{"Plan.docx"} · Version {2}</DocumentLabel></button>);
  expect(screen.getByRole("button")).toHaveAccessibleName("Plan.docx · Version 2");
  expect(container.querySelectorAll("[data-file-type=word]")).toHaveLength(1);
});

test("search results use the filename or MIME type before version metadata", async () => {
  const documents = Array.from({ length: 8 }, (_, id) => ({
    id: id + 1, documentName: id ? "Report.pdf" : "Photo", mimeType: id ? null : "image/jpeg",
  }));
  render(<DocumentVersionSelect aria-label="Evidence" documents={documents} />);
  fireEvent.click(screen.getByLabelText("Evidence"));
  await screen.findByRole("dialog");
  expect(document.querySelectorAll("[data-file-type=pdf]")).toHaveLength(7);
  expect(document.querySelectorAll("[data-file-type=image]")).toHaveLength(1);
});
