from pathlib import Path
def edit(path,*pairs):
 p=Path('src/'+path)
 b=p.read_bytes()
 for a,z in pairs:
  assert a.encode() in b,a
  b=b.replace(a.encode(),z.encode())
 p.write_bytes(b)
Path('src/utils/financialReference.js').write_text('''const labels = {
  TRANSACTION: "Transaction", PAYMENT_ORDER: "Payment order", BUDGET: "Budget",
  transactionId: "Transaction", paymentOrderId: "Payment order", budgetId: "Budget",
  originBudgetId: "Budget", targetBudgetId: "Budget", executableBudgetId: "Budget",
  costDetailId: "Cost detail", targetCostDetailId: "Cost detail", recipientId: "Recipient",
  originalReceiptId: "Funding receipt", replacesReceiptId: "Funding receipt", replacementReceiptId: "Funding receipt",
  originalPaymentId: "Outgoing payment", replacesPaymentId: "Outgoing payment", replacementPaymentId: "Outgoing payment",
};

export function financialReference(field, id) {
  if (!Object.prototype.hasOwnProperty.call(labels, field) || id == null || !String(id).trim()) return null;
  return `${labels[field]} #${id}`;
}
''')
edit('utils/auditEvents.js',('export const AUDIT_ACTION_LABELS', 'import { financialReference } from "./financialReference";\n\nexport const AUDIT_ACTION_LABELS'),('return event.entityName || capturedTitle || event.costDetailContext?.costDescription','return [event.entityName, capturedTitle, event.costDetailContext?.costDescription'),('|| event.allocationContext?.costDetail?.label || event.lineContext?.costDetail?.label',', event.allocationContext?.costDetail?.label, event.lineContext?.costDetail?.label'),('|| event.recipientContext?.organization?.label || event.signatureContext?.employee?.label',', event.recipientContext?.organization?.label, event.signatureContext?.employee?.label'),('|| party?.label || party?.name || "Name not recorded";', ''', party?.label, party?.name].find(name => typeof name === "string" && name.trim())
    || financialReference(event.entityType, event.entityId)
    || (event.entityId != null && auditActionLabel(event).includes(`#${event.entityId}`) ? null : "Name not recorded");'''))
for path in ['components/RecordHistory/RecordHistory.jsx','pages/Admin/AuditHistory/AuditHistory.jsx']:
 arg='{ ...event, entityType: event.entityType ?? entityType, entityId: event.entityId ?? entityId }' if 'RecordHistory' in path else 'event'
 edit(path,('result.content.map(event => <HistoryEntry','result.content.map(event => { const name = auditRecordName('+arg+'); return <HistoryEntry'),('<span> · {auditRecordName(event)}</span>','{name && <span> · {name}</span>}'),('</HistoryEntry>)}','</HistoryEntry>; })}'))
for name in ['RecordReference','AuditFieldChanges']:
 path='components/'+name+'/'+name+'.jsx'
 edit(path,('import DocumentLabel' if name=='RecordReference' else 'import DetailsGrid','import { financialReference } from "../../utils/financialReference";\n'+('import DocumentLabel' if name=='RecordReference' else 'import DetailsGrid')))
 if name=='RecordReference':
  line=next(l for l in Path('src/'+path).read_text(encoding='utf8').splitlines() if 'if (/^' in l)
  edit(path,(line,'  const reference = financialReference(field, value);\n  if (reference) return decorate(field, reference);'))
 else:
  edit(path,('formatFieldValue = (value, type)', 'formatFieldValue = (value, type, field)'),('return label ?','if (!label && financialReference(field, value.id)) return financialReference(field, value.id);\n    return label ?'),('Value, change.type)', 'Value, change.type, change.field)'))
for n in ['SignatureAuditDetails','CostDetailAuditDetails']:
 for ext in ['.jsx','.test.jsx']:
  edit('components/'+n+'/'+n+ext,(' (name not recorded)',''))
edit('components/BudgetExecution/ExecutionAuditContext.jsx',('`#${id} · Name not recorded`','`#${id}`'))
