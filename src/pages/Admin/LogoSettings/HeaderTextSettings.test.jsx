import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrandingProvider } from "../../../context/BrandingContext";
import { appFetch } from "../../../utils/appFetch";
import { DEFAULT_TITLE, DEFAULT_SUBTITLE } from "../../../utils/brandingText";
import HeaderTextSettings from "./HeaderTextSettings";

jest.mock("../../../utils/appFetch", () => ({ appFetch: jest.fn() }));

function open(data, save) {
  appFetch.mockResolvedValueOnce({ ok: true, json: async () => data });
  render(<BrandingProvider><HeaderTextSettings authFetch={save} /></BrandingProvider>);
  return screen.findByDisplayValue(data.applicationTitle || DEFAULT_TITLE);
}

test("saves a title and an intentionally hidden subtitle", async () => {
  const save = jest.fn(async (_, options) => ({ ok: true, json: async () => JSON.parse(options.body) }));
  const title = await open({}, save);
  await waitFor(() => expect(title).toBeEnabled());
  fireEvent.change(title, { target: { value: "  Relief team  " } });
  fireEvent.change(screen.getByDisplayValue(DEFAULT_SUBTITLE), { target: { value: "" } });
  fireEvent.click(screen.getByText("Save header"));
  await screen.findByText("Application header saved.");
  expect(save).toHaveBeenCalledWith(expect.stringMatching(/api\/branding\/header$/), expect.objectContaining({
    method: "PUT", body: JSON.stringify({ applicationTitle: "Relief team", applicationSubtitle: "" }),
  }));
  expect(title).toHaveValue("Relief team");
  expect(screen.getByLabelText("Application subtitle")).toHaveValue("");
});

test("loads a hidden subtitle, previews defaults and keeps failed edits", async () => {
  const title = await open({ applicationTitle: "Team", applicationSubtitle: "" }, async () => ({ ok: false }));
  expect(screen.getByLabelText("Application subtitle")).toHaveValue("");
  fireEvent.change(title, { target: { value: " " } });
  expect(screen.getByRole("button", { name: "Save header" })).toBeDisabled();
  fireEvent.click(screen.getByText("Restore default text"));
  fireEvent.click(screen.getByText("Save header"));
  await screen.findByText(/Could not save/);
  expect(title).toHaveValue(DEFAULT_TITLE);
  fireEvent.click(screen.getByText("Cancel changes"));
  expect(title).toHaveValue("Team");
});
