import { fireEvent, render, screen } from "@testing-library/react";
import RecordWorkspace from "./RecordWorkspace";

test("keeps the active record in place and preserves its editor across filtered pages", () => {
  const records = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const workspace = (rows, selected) => (
    <RecordWorkspace records={rows} selected={selected} onOpen={jest.fn()}
      detail={<section><input aria-label="Draft" /></section>}>
      {(row, summary, opener) => (
        <li key={row.id} {...summary}><button {...opener}>Open {row.id}</button></li>
      )}
    </RecordWorkspace>
  );
  const view = render(workspace(records, "2"));
  const draft = screen.getByLabelText("Draft");
  expect(screen.getAllByRole("listitem").map(item => item.textContent)).toEqual(["Open 1", "", "Open 3"]);
  fireEvent.change(draft, { target: { value: "In progress" } });
  view.rerender(workspace([records[2]], "2"));
  expect(screen.getByLabelText("Draft")).toBe(draft);
  view.rerender(workspace(records, "2"));
  expect(screen.getByLabelText("Draft")).toHaveValue("In progress");
  view.rerender(workspace(records, null));
  expect(screen.getByText("Open 2")).toHaveFocus();
});
