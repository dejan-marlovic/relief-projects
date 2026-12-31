from pathlib import Path
for name,data,var,label,close,id in [('Results','state','i','indicator','indicator',41),('Travel','list','record','request','request',31)]:
 f=Path('src/pages')/name/(name+'.jsx')
 s=f.read_text()
 pos=s.index('import RecordExcerpt')
 s=s[:pos]+'import RecordWorkspace from "../../components/RecordCard/RecordWorkspace";\n'+s[pos:]
 line=next(l for l in s.splitlines() if '<ul className={styles.list}>' in l)
 detail=next(l for l in s.splitlines() if '{selected && <' in l and 'Detail openSequence' in l)
 body=line.split(' => <RecordCard')[1].split('</RecordCard>')[0]
 body=body.replace(' as="li"', ' as="li" {...summaryProps}').replace('onClick={() => { setSelected('+var+'.id); setOpenSequence(n => n + 1); }}','{...openProps}')
 assert 'openProps' in body
 body=body.replace('><RecordHeader','>\n          <RecordHeader').replace('</RecordHeader>','</RecordHeader>\n          ').replace('<RecordCardActions','\n            <RecordCardActions').replace('</RecordCardActions>','</RecordCardActions>\n          ')
 s=s.replace(detail+'\n','').replace(line,'''    <RecordWorkspace className={styles.list} records={'''+data+'''.data?.content} selected={selected}
      onOpen={id => { setSelected(id); setOpenSequence(n => n + 1); }}
      detail={'''+detail.strip()[1:]+'''>
      {('''+var+''', summaryProps, openProps) => (
        <RecordCard'''+body+'''
        </RecordCard>
      )}
    </RecordWorkspace>''')
 f.write_text(s)
 f=f.with_suffix('.test.jsx')
 s=f.read_text()
 i=s.index('\n',s.index('async function open()'))
 s=s[:i]+'''
test("opening a '''+label+''' replaces its summary and closing restores keyboard focus", async () => {
  await open();
  const opener = /Open '''+label+''' #'''+str(id)+''' /;
  expect(screen.queryByRole("button", { name: opener })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close '''+close+'''" }));
  expect(await screen.findByRole("button", { name: opener })).toHaveFocus();
});
'''+s[i:]
 f.write_text(s)
