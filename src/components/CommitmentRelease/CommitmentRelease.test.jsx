import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import CommitmentRelease from "./CommitmentRelease";
import { BASE_URL } from "../../config/api";

jest.mock("../DocumentVersionSelect/DocumentVersionSelect", () => ({ documents, children, ...props }) =>
  <select {...props}>{children}{documents.map(d => <option key={d.id} value={d.id}>{d.documentName}</option>)}</select>);
const reply = value => ({ ok: true, text: async () => JSON.stringify(value) });
const data = { projectId: 8, currency: "SEK", currencyId: 9, original: "100", gross: "10", balance: { remaining: "90", released: "0", compatible: true, revision: 0 }, canRequest: true, history: [] };
const pending = { ...data, canRequest: false, balance: { ...data.balance, pending: true, revision: 1 }, history: [{ id: 5, amount: "20", actionName: "REQUEST", actorName: "Finance", reason: "Unused", documentName: "Evidence", documentVersion: 2, documentId: 4, recordedAt: "2026-12-27T00:00:00Z" }] };
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
async function open(kind, authFetch) {
  render(<CommitmentRelease id={7} kind={kind} authFetch={authFetch} onChanged={jest.fn()} />);
  fireEvent.click(screen.getByText(/commitment release/i));
  await screen.findByText(/Original .* commitment/);
}
test.each(["FUNDING", "PAYMENT"])("%s submits exact partial amount and version only after confirmation", async kind => {
  const fetch = jest.fn().mockResolvedValueOnce(reply(data)).mockResolvedValueOnce(reply([{ id: 4, documentName: "Evidence", projectId: 8, isDeleted: false }])).mockResolvedValueOnce(reply(pending));
  await open(kind, fetch);
  fireEvent.click(screen.getByText("Request release"));
  await screen.findByText("Evidence");
  change(/Amount to release/, "20");
  change(/Supporting evidence/, "4");
  change(/Decision reason/, "Unused");
  const save = screen.getByText("Submit release request");
  expect(save).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(save);
  await screen.findByText(/Awaiting independent review/);
  expect(fetch.mock.calls[2][0]).toBe(BASE_URL + "/api/commitment-releases/" + kind + "/7");
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({ revision: 0, amount: "20", currencyId: 9, expectedRemaining: "90", action: "REQUEST", reason: "Unused", documentId: 4 });
  expect(screen.queryByText("Approve release")).toBeNull();
});
test("independent reviewer approves the locked request without editing amounts", async () => {
  const fetch = jest.fn().mockResolvedValueOnce(reply({ ...pending, canReview: true })).mockResolvedValueOnce(reply(data));
  await open("PAYMENT", fetch);
  fireEvent.click(screen.getByText("Approve release"));
  expect(screen.queryByRole("spinbutton")).toBeNull();
  change(/Decision reason/, "Reviewed");
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("Confirm approval"));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ revision: 1, action: "APPROVE", reason: "Reviewed" });
});
