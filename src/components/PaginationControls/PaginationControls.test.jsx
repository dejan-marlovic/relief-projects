import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import PaginationControls from "./PaginationControls";

test("empty and unavailable lists cannot navigate forward", () => {
  const { rerender } = render(<PaginationControls page={0} totalPages={0} totalElements={0} onPage={jest.fn()} />);
  expect(screen.getByText("0 entries · Page 0 of 0")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  rerender(<PaginationControls page={0} onPage={jest.fn()} />);
  expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
});

test("retains history direction, displayed page and editing locks", () => {
  const onPage = jest.fn();
  const props = { page: 1, totalPages: 3, totalElements: 44, onPage, previousLabel: "Newer history", nextLabel: "Older history", latestLabel: "Latest history", displayedPage: 0 };
  const { rerender } = render(<PaginationControls {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Older history" }));
  expect(onPage).toHaveBeenLastCalledWith(2);
  fireEvent.click(screen.getByRole("button", { name: "Latest history" }));
  expect(onPage).toHaveBeenLastCalledWith(0);
  expect(screen.getByText("44 entries · Page 1 of 3")).toBeInTheDocument();
  rerender(<PaginationControls {...props} disabled />);
  screen.getAllByRole("button").forEach(button => expect(button).toBeDisabled());
});
