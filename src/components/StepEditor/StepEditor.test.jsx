import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import StepEditor from "./StepEditor";

test("names the editor, explains its purpose and closes without submitting", () => {
  const submit = jest.fn(event => event.preventDefault());
  const close = jest.fn();
  render(<StepEditor title="Edit report" description="Record the actual trip." onSubmit={submit} onClose={close} actions={<button type="submit">Save decision</button>}><input aria-label="Outcome" /></StepEditor>);
  expect(screen.getByRole("form", { name: "Edit report" })).toHaveAccessibleDescription("Record the actual trip.");
  fireEvent.click(screen.getByRole("button", { name: "Close editor" }));
  expect(close).toHaveBeenCalledTimes(1);
  expect(submit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Save decision" }));
  expect(submit).toHaveBeenCalledTimes(1);
});

test("retains disabled action guards and names a rich heading", () => {
  render(<StepEditor title={<>Receipt <strong>example</strong></>} description="Record received funding." footer={<fieldset disabled><button type="submit">Confirm receipt</button></fieldset>}><input aria-label="Amount" /></StepEditor>);
  expect(screen.getByRole("form", { name: "Receipt example" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Confirm receipt" })).toBeDisabled();
});

test("native editors retain their ref and focused field across saved renders", () => {
  const ref = React.createRef();
  const view = saved => <StepEditor nativeFormRef={ref} title="Edit follow-up" description="Record the task." saveMode="automatic"><input aria-label="Task" defaultValue="Visit" /><span>{saved ? "Saved" : "Pending"}</span></StepEditor>;
  const { rerender } = render(view(false));
  const field = screen.getByLabelText("Task");
  field.focus();
  const form = ref.current;
  rerender(view(true));
  expect(ref.current).toBe(form);
  expect(field).toHaveFocus();
  expect(screen.getByText("Changes save automatically. Closing keeps saved changes.")).toBeInTheDocument();
});
