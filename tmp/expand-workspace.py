from pathlib import Path
def edit(path,*pairs):
 p=Path(path)
 s=p.read_bytes()
 for a,b in pairs:
  assert s.count(a.encode())==1,a
  s=s.replace(a.encode(),b.encode())
 p.write_bytes(s)
edit('src/components/RecordCard/RecordWorkspace.jsx',
 ('const target = opener || list.current;', '''const target = opener || list.current;
    const card = opener?.closest("[data-record-card]");
    if (card && window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) {
      card.animate?.([{ backgroundColor: "var(--color-primary-a08)" }, { backgroundColor: getComputedStyle(card).backgroundColor }], { duration: 300 });
    }'''),
 ('if (offset) window.scrollBy(0, offset);','''if (offset) window.scrollBy(0, offset);
      opener.scrollIntoView?.({ block: "nearest" });'''),
 ('<li key={"detail-" + selected}', '<li data-workspace-detail="" key={"detail-" + selected}'))
f=Path('src/pages/Management/Management.jsx')
s=f.read_text()
line=next(l for l in s.splitlines() if '<ul className={styles.list}>' in l)
detail=next(l for l in s.splitlines() if '{selected && <RecordDetail' in l)
body=line.split(' => <RecordCard')[1].split('</RecordCard>')[0]
body=body.replace(' as="li"', ' as="li" {...summaryProps}').replace('onClick={() => { setSelected(record.id); setOpenSequence(n => n + 1); }}','{...openProps}')
body=body.replace('><RecordHeader','>\n          <RecordHeader').replace('</RecordHeader>','</RecordHeader>\n          ').replace('<RecordCardActions','\n            <RecordCardActions').replace('</RecordCardActions>','</RecordCardActions>\n          ')
s=s.replace('import RecordExcerpt','import RecordWorkspace from "../../components/RecordCard/RecordWorkspace";\nimport RecordExcerpt').replace(detail+'\n','').replace(line,'''    <RecordWorkspace className={styles.list} records={list.data?.content} selected={selected}
      onOpen={id => { setSelected(id); setOpenSequence(n => n + 1); }}
      detail={'''+detail.strip()[1:]+'''>
      {(record, summaryProps, openProps) => (
        <RecordCard'''+body+'''
        </RecordCard>
      )}
    </RecordWorkspace>''')
f.write_text(s)
f=Path('src/pages/Management/Management.test.jsx')
s=f.read_text()
a=s.index('    const count = scroll.mock.calls.length;',s.index('test("opening a finding'))
b=s.index('    expect(writes()',a)
s=s[:a]+'''    expect(screen.queryByRole("button", { name: /Open record #51/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close record" }));
    const opener = screen.getByRole("button", { name: /Open record #51/ });
    expect(opener).toHaveFocus();
    fireEvent.click(opener);
    await waitFor(() => expect(screen.getByRole("button", { name: "Close record" })).toHaveFocus());
'''+s[b:]
f.write_text(s)
f=Path('src/pages/Documents/Documents.js')
s=f.read_text()
line=next(l for l in s.splitlines() if '{historyDocument && <DocumentVersions' in l)
s=s.replace('import RecordCard,','import RecordWorkspace from "../../components/RecordCard/RecordWorkspace";\nimport RecordCard,').replace(line+'\n','')
s=s.replace('  const categoryOptions = categories.map','''  // After replacement, the current version gets a new ID but stays in the same family.
  const historyRow = historyDocument && (visibleDocuments.find(doc => doc.id === historyDocument.id)
    || visibleDocuments.find(doc => doc.isCurrent && (doc.rootDocumentId ?? doc.id) === (historyDocument.rootDocumentId ?? historyDocument.id))
    || historyDocument);
  const categoryOptions = categories.map''')
a=s.index('            {visibleDocuments.length > 0')
b=s.index(' data-mobile-tile={doc.documentName}',a)
s=s[:a]+'''            {(visibleDocuments.length > 0 || historyDocument) && (
              <RecordWorkspace className={styles.documentsList} records={visibleDocuments} selected={historyRow?.id}
                onOpen={id => {
                  if (!confirmDiscardUnsavedChanges()) return;
                  setEditing(null);
                  setHistoryDocument(visibleDocuments.find(doc => doc.id === id));
                }}
                detail={'''+line.strip()[1:]+'''>
                {(doc, summaryProps, openProps) => (
                  <RecordCard as="li" {...summaryProps}'''+s[b:]
s=s.replace('onClick={() => { if (!confirmDiscardUnsavedChanges()) return; setEditing(null); setHistoryDocument({ ...doc }); }}','{...openProps}').replace('                ))}\n              </ul>', '                )}\n              </RecordWorkspace>')
f.write_text(s)
f=Path('src/pages/Risks/Risks.jsx')
s=f.read_text().replace('<RecordExcerpt text={risk.description} /><RecordExcerpt text={risk.mitigationPlan} label="Mitigation" />','<div data-risk-preview=""><RecordExcerpt text={risk.description} /><RecordExcerpt text={risk.mitigationPlan} label="Mitigation" /></div>')
f.write_text(s)
