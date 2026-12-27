import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import RecordCard from "./RecordCard";
import RecordWorkspace from "./RecordWorkspace";

test("static cards expose content without a disclosure", () => {
  render(<RecordCard label="Receipt">Received</RecordCard>);
  expect(screen.getByText("Received")).toBeVisible();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

test("inline cards retain drafts and open independently", () => {
  render(<>{["A", "B"].map(name =>
    <RecordCard key={name} mode="expandable" name={name} label="Task" summary={name}>
      <input aria-label={name} />
    </RecordCard>
  )}</>);
  const toggle = screen.getByRole("button", { name: "Expand A" });
  fireEvent.click(toggle);
  fireEvent.change(screen.getByLabelText("A"), { target: { value: "draft" } });
  fireEvent.click(toggle);
  expect(screen.getByLabelText("A")).not.toBeVisible();
  fireEvent.click(toggle);
  expect(screen.getByLabelText("A")).toHaveValue("draft");
  expect(screen.getByRole("button", { name: "Expand B" })).toHaveAttribute("aria-expanded", "false");
});

test("controlled expansion respects a declined close request", () => {
  const request = jest.fn();
  render(<RecordCard mode="expandable" expanded onExpandedChange={request} label="Organisation" name="Clearwell">Draft</RecordCard>);
  fireEvent.click(screen.getByRole("button", { name: "Collapse Clearwell" }));
  expect(request).toHaveBeenCalledWith(false);
  expect(screen.getByText("Draft")).toBeVisible();
});

test("workspace mode hands selection to the list and restores focus on close", () => {
  function Example() {
    const [selected, select] = React.useState(null);
    return <RecordWorkspace records={[{ id: 1 }]} selected={selected} onOpen={select}
      detail={<RecordCard mode="workspace" viewing label="Indicator" toggleLabel="Close" toggleProps={{ onClick: () => select(null) }}>Details</RecordCard>}>
      {(row, summary, opener) => <RecordCard as="li" key={row.id} {...summary} mode="workspace" label="Indicator" toggleLabel="Open" toggleProps={opener} />}
    </RecordWorkspace>;
  }
  render(<Example />);
  const button = screen.getByRole("button", { name: "Open" });
  fireEvent.click(button);
  expect(button).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Close", expanded: true }));
  expect(button).toHaveFocus();
});
