import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import useHistoryReveal from "./useHistoryReveal";

function History({ selection, content }) {
  const ref = useHistoryReveal(selection);
  return <section ref={ref} tabIndex={-1} aria-label="History"><button>Close history</button>{content}</section>;
}

test("history selections reveal and focus the section, but loaded data does not move it", async () => {
  const original = Element.prototype.scrollIntoView;
  const scroll = jest.fn();
  Element.prototype.scrollIntoView = scroll;
  try {
    const selection = { id: 1 };
    const { rerender } = render(<History selection={selection} content="Loading" />);
    await waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("region", { name: "History" })).toHaveFocus();
    rerender(<History selection={selection} content="Loaded history" />);
    expect(scroll).toHaveBeenCalledTimes(1);
    rerender(<History selection={{ id: 1 }} content="Loaded history" />);
    await waitFor(() => expect(scroll).toHaveBeenCalledTimes(2));
    rerender(<History selection={false} content="Closed" />);
    expect(scroll).toHaveBeenCalledTimes(2);
  } finally { Element.prototype.scrollIntoView = original; }
});
