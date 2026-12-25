import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ThemeSettings from "./ThemeSettings";

jest.mock("../../../utils/http", () => ({ createAuthFetch: () => () => new Promise(() => {}) }));
jest.mock("../../../context/BrandingContext", () => ({
  useBranding: () => ({ customThemes: [], colorTheme: "default" }),
}));
jest.mock("../../../context/UnsavedChangesContext", () => ({ useUnsavedChange: () => {} }));

function openCreator() {
  render(<MemoryRouter><ThemeSettings /></MemoryRouter>);
  fireEvent.click(screen.getByText("Create custom theme"));
  return screen.getByLabelText("Primary color");
}

test.each(["#006CB2", "006cb2", "  #006cb2\n"])("pasting %j replaces the entire code and updates the swatch", input => {
  const field = openCreator();
  field.setSelectionRange(3, 3);
  fireEvent.paste(field, { clipboardData: { getData: () => input } });
  expect(field).toHaveValue("#006CB2");
  expect(screen.getByLabelText("Pick primary color")).toHaveValue("#006cb2");
});

test("incomplete codes block saving and the picker can restore a valid value", () => {
  const field = openCreator();
  fireEvent.change(field, { target: { value: "#00" } });
  expect(field.checkValidity()).toBe(false);
  fireEvent.change(screen.getByLabelText("Pick primary color"), { target: { value: "#004c7d" } });
  expect(field).toHaveValue("#004C7D");
  expect(field.checkValidity()).toBe(true);
  fireEvent.change(field, { target: { value: "f0f6fa" } });
  fireEvent.blur(field);
  expect(field).toHaveValue("#F0F6FA");
});

test("clearing a colour restores its default", () => {
  const field = openCreator();
  fireEvent.change(field, { target: { value: "#006CB2" } });
  fireEvent.change(field, { target: { value: "" } });
  fireEvent.blur(field);
  expect(field).toHaveValue("#4A90E2");
});

test("theme uploads open their own picker and accept a dropped image without submitting", () => {
  openCreator();
  const picker = screen.getByLabelText("Application logo");
  const click = jest.spyOn(picker, "click");
  fireEvent.click(screen.getByRole("button", { name: /Choose a logo/i }));
  expect(click).toHaveBeenCalledTimes(1);
  const original = [URL.createObjectURL, URL.revokeObjectURL];
  URL.createObjectURL = jest.fn(() => "blob:icon");
  URL.revokeObjectURL = jest.fn();
  try {
    const file = new File(["icon"], "demo.png", { type: "image/png" });
    fireEvent.drop(screen.getByRole("button", { name: /Choose a favicon/i }), {
      dataTransfer: { files: [file] },
    });
    expect(screen.getByText("demo.png")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Undo favicon change"));
    expect(screen.queryByText("demo.png")).toBeNull();
  } finally {
    [URL.createObjectURL, URL.revokeObjectURL] = original;
  }
});
