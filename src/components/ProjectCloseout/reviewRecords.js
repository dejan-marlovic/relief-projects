import { BASE_URL } from "../../config/api";
import { safeReadJson } from "../../utils/http";
import { exactAmount } from "../../utils/paymentFunding";

const api = BASE_URL + "/api";
const label = code => String(code || "Unavailable").toLowerCase().replaceAll("_", " ");
const amount = value => value == null ? "Unavailable" : exactAmount(value);

async function pages(get, url) {
  const rows = [];
  for (let page = 0; ; page++) {
    const data = await get(url + (url.includes("?") ? "&" : "?") + "page=" + page + "&size=20");
    if (!Array.isArray(data.content) || !Number.isInteger(data.totalPages)) throw new Error("Incomplete record list");
    for (const row of data.content) rows.push({ ...row, page });
    if (page + 1 >= data.totalPages) return rows;
    if (!data.content.length) throw new Error("Missing record page");
  }
}

async function financialRecords(get, projectId, payment) {
  const type = payment ? "PAYMENT" : "FUNDING";
  const diagnostics = await pages(get, api + "/projects/" + projectId + "/closeout/financial-attention");
  const affected = diagnostics.filter(row => row.recordType === type && row.coverage === "COMPLETE" && row.recordId &&
    (!["COMMITMENT_RELEASED", payment ? "RECIPIENT_FULLY_PAID" : "FULLY_RECEIVED"].includes(row.status) || row.issueCodes?.length));
  if (!affected.length) return [];
  // Optional display names come only from the same authorized lists as Finance.
  const list = async path => {
    const rows = await get(api + path).catch(() => []);
    return Array.isArray(rows) ? rows : [];
  };
  const [records, orgs] = await Promise.all([
    list((payment ? "/payment-orders" : "/transactions") + "/project/" + projectId),
    payment ? [] : list("/organizations/active/options")
  ]);
  const names = new Map(orgs.map(org => [String(org.id), org.name]));
  const byId = new Map(records.map(record => [String(record.id), record]));
  return affected.map(row => {
    const record = byId.get(String(row.recordId));
    const s = row.summary || {};
    const currency = payment ? s.currentOrderConfiguration?.currency : s.currentFundingCurrency?.currency;
    const name = payment ? record?.paymentOrderDescription : names.get(String(record?.financierOrganizationId)) || record?.transactionDescription;
    const status = label(row.status);
    const issues = (row.issueCodes || []).map(code => s.issues?.find(i => i.code === code)?.message || label(code));
    return {
      id: row.recordId, title: (payment ? "Payment order #" : "Transaction #") + row.recordId,
      name: name || row.recordName, unavailable: !record,
      detail: (payment ? "Committed " + amount(s.orderCommitment) + " · Paid " + amount(s.paidTotal)
        : "Approved " + amount(s.approvedFunding) + " · Received " + amount(s.receivedTotal)) +
        " · Current currency " + (currency?.name || "unavailable"),
      reason: [status.charAt(0).toUpperCase() + status.slice(1), ...issues].join(" · ")
    };
  });
}

export async function reviewRecords(group, projectId, authFetch, signal) {
  const get = async url => {
    const response = await authFetch(url, { signal, cache: "no-store" });
    if (!response.ok) throw new Error("Record list unavailable");
    return safeReadJson(response);
  };
  const project = api + "/projects/" + projectId;
  if (group === "payments" || group === "transactions") return financialRecords(get, projectId, group === "payments");
  if (group === "documents") {
    const checklist = await get(project + "/document-checklist");
    return checklist.items.filter(item => !["NOT_APPLICABLE", "EVIDENCE_RECORDED"].includes(item.state) ||
      item.evidence?.some(doc => doc.downloadEligible === false)).map(item => ({
      id: item.itemKey, title: item.label, reason: item.evidence?.some(doc => doc.downloadEligible === false)
        ? "Review unavailable evidence links" : label(item.state)
    }));
  }
  const risk = group === "risks";
  const rows = await pages(get, project + "/" + group + "?status=ALL&deleted=false" + (risk ? "&overdue=false" : ""));
  return rows.filter(r => r.status === "OPEN").map(r => ({
    id: r.id, page: r.page, title: r.title,
    detail: [(risk ? r.ownerName : r.assignee?.displayName) || "Owner unavailable",
      (risk ? "Review " : "Due ") + ((risk ? r.reviewDate : r.dueDate) || "date unavailable")].join(" · "),
    reason: ["Open", (risk ? r.reviewBucket : r.dueBucket) === "OVERDUE" && "Overdue",
      (risk ? r.ownerInactive : r.assignee?.isDeleted) && "Check owner",
      risk && (!r.likelihood || !r.impact) && "Assessment incomplete"].filter(Boolean).join(" · ")
  }));
}
