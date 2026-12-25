import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BrandingProvider, useBranding } from "../../../context/BrandingContext";
import { appFetch } from "../../../utils/appFetch";
import { DEFAULT_TITLE, DEFAULT_SUBTITLE } from "../../../utils/brandingText";
import ThemeSettings from "./ThemeSettings";

jest.mock("../../../utils/appFetch", () => ({ appFetch: jest.fn() }));

const active = {
  colorTheme: "custom-demo", applicationTitle: "Islamic Relief Sverige",
  applicationSubtitle: "En värld som bryr sig", customLogo: true, logoUrl: "/logo-demo",
  customFavicon: true, faviconUrl: "/icon-demo",
  customThemes: [{ id: "custom-demo", name: "Sweden", themeColors: {
    primary: "#006cb2", background: "#ffffff", surface: "#ffffff", text: "#111827",
    success: "#1f9d55", warning: "#f59e0b", danger: "#e74c3c",
  } }],
};
function CurrentHeader() {
  const { applicationTitle, applicationSubtitle, customLogo, customFavicon } = useBranding();
  return <div data-testid="current">{[applicationTitle, applicationSubtitle, customLogo, customFavicon].join("|")}</div>;
}

function response(data, ok = true) {
  return { ok, json: async () => data, text: async () => JSON.stringify(data) };
}

async function setup(save) {
  appFetch.mockImplementation(async (url, options) => {
    if (options?.method && options.method !== "GET") return save(url, options);
    if (url.endsWith("/branding")) return response(active);
    return response(url.endsWith("custom-demo") ? active : {});
  });
  render(<MemoryRouter><BrandingProvider><CurrentHeader /><ThemeSettings /></BrandingProvider></MemoryRouter>);
  await waitFor(() => expect(screen.getByLabelText("Edit Sweden")).toBeEnabled());
}

function readProfile(body) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(JSON.parse(reader.result));
    reader.readAsText(body.get("profile"));
  });
}

test("a name is enough for a new theme and saving keeps the active branding", async () => {
  const save = jest.fn(() => response(active));
  await setup(save);
  fireEvent.click(screen.getByText("Create custom theme"));
  fireEvent.change(screen.getByLabelText("Theme name"), { target: { value: "Training" } });
  fireEvent.click(screen.getByText("Save custom theme"));
  await screen.findByText("Theme saved.");
  const [url, options] = save.mock.calls[0];
  expect(url).toMatch(/branding\/profiles$/);
  expect(await readProfile(options.body)).toMatchObject({
    id: null, duplicateFrom: null, applicationTitle: "", applicationSubtitle: "", hideSubtitle: false,
    palette: { name: "Training", primary: "#4a90e2" },
  });
  expect(options.body.has("logo")).toBe(false);
  expect(screen.getByTestId("current")).toHaveTextContent(active.applicationTitle);
});

test("duplicating copies the source and failed saves preserve edits", async () => {
  const save = jest.fn(() => response({ message: "Duplicate name" }, false));
  await setup(save);
  expect(screen.queryByLabelText("Delete Sweden")).toBeNull();
  fireEvent.click(screen.getByLabelText("Duplicate Sweden"));
  expect(screen.getByLabelText("Application title")).toHaveValue(active.applicationTitle);
  expect(screen.getByLabelText("Application subtitle")).toHaveValue(active.applicationSubtitle);
  fireEvent.click(screen.getByLabelText("Hide subtitle"));
  fireEvent.click(screen.getByText("Save custom theme"));
  await screen.findByText("Duplicate name");
  expect(await readProfile(save.mock.calls[0][1].body)).toMatchObject({
    id: null, duplicateFrom: active.colorTheme, hideSubtitle: true, palette: { primary: "#006cb2" },
  });
  expect(screen.getByLabelText("Hide subtitle")).toBeChecked();
  fireEvent.click(screen.getByText("Restore default text"));
  expect(screen.getByLabelText("Application title")).toHaveValue("");
  fireEvent.click(screen.getByText("Close editor"));
  expect(screen.getByTestId("current")).toHaveTextContent(active.applicationSubtitle);
});

test("activation replaces the entire identity and falls back to default text and assets", async () => {
  await setup(() => response({ colorTheme: "forest", customThemes: active.customThemes }));
  expect(screen.getByRole("radio", { name: "Activate Sweden" })).toBeChecked();
  fireEvent.click(screen.getByLabelText("Activate Forest Green"));
  await screen.findByText("Forest Green is active.");
  expect(screen.getByRole("radio", { name: "Activate Forest Green" })).toBeChecked();
  expect(screen.getByLabelText("Activate Sweden")).not.toBeChecked();
  expect(screen.getByTestId("current")).toHaveTextContent([DEFAULT_TITLE, DEFAULT_SUBTITLE, false, false].join("|"));
  expect(screen.getByLabelText("Delete Sweden")).toBeEnabled();
});
