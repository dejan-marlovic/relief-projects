import { render, screen } from "@testing-library/react";
import FollowUpDetails from "./FollowUpDetails";

const task = { id: 3, title: "Review distribution lists", description: "Sample the next distribution", status: "OPEN", dueDate: "2026-10-31", assignee: { displayName: "Alex" }, createdAt: "2026-10-01T09:00:00Z", createdBy: { username: "manager" }, updatedAt: "2026-10-02T09:00:00Z", updatedBy: { username: "reviewer" } };

test("the expanded card shows details without a second disclosure", () => {
  render(<FollowUpDetails task={task} />);
  expect(screen.getByText(task.description)).toBeVisible();
  expect(screen.getByText("Alex")).toBeVisible();
  expect(screen.getByText("2026-10-31")).toBeVisible();
});
