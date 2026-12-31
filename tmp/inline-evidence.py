from pathlib import Path
f=Path('src/pages/Results/Results.jsx')
s=f.read_text()
a=s.index('  const state = useIndicatorRead')
b=s.index('    {state.data?.content.map',a)
s=s[:a]+'''  // The result already includes the first page of evidence, including removed links.
  const embedded = page === 0 && Array.isArray(result.evidence?.content);
  const state = useIndicatorRead(authFetch, embedded ? null : `${endpoint}/results/${result.id}/evidence?page=${page}&size=20`, refresh);
  const data = embedded ? result.evidence : state.data;
  return <section aria-label={`Evidence for report ${result.id}`} className={styles.evidence}>
    <h5>Evidence{data && ` (${data.totalElements})`}</h5>
    {!embedded && <ReadState state={state} />}
    {error && <ErrorState>{error}</ErrorState>}
'''+s[b:]
s=s.replace('{state.data?.content.map(e =>','{data?.content.map(e =>').replace('    {state.data && !state.data.content.length && <p>No evidence associations.</p>}','    {data && !data.content.length && <p>{page ? "No evidence on this page." : "No evidence linked."}</p>}')
s=s.replace('<Pagination data={state.data} page={page} setPage={setPage} label="evidence" disabled={state.loading} />','{(page > 0 || data?.totalPages > 1) && <Pagination data={data} page={page} setPage={setPage} label="evidence" disabled={state.loading} />}')
s=''.join(l for l in s.splitlines(True) if 'setEvidenceOpen' not in l)
s=s.replace('{evidenceOpen && <Evidence result={result} endpoint={endpoint} authFetch={authFetch} refresh={refresh} open={open} locked={locked} />}','<Evidence result={result} endpoint={endpoint} authFetch={authFetch} refresh={refresh} open={open} locked={locked} />')
f.write_text(s)
f=f.with_name('Results.module.scss')
with f.open('a') as out:out.write('''
.evidence {
  margin-block-start: 1rem;
  padding-block-start: .75rem;
  border-top: 1px solid var(--color-border-subtle);

  h5 { margin: 0; font-size: .95rem; color: var(--color-primary); }
  > p { margin: .35rem 0 0; font-size: .9rem; }
  > article:last-child { margin-bottom: 0; }
}
''')
f=f.with_name('Results.test.jsx')
s=f.read_text().replace('  await open(); fireEvent.click(screen.getByText(/Show evidence/)); await screen.findByText(/First evidence/);','''  reports[0].evidence = { ...page([{ id: 1, documentId: 42, capturedName: "First evidence", versionNumber: 1, associationActive: true, availability: "AVAILABLE", permissions: {} }]), totalElements: 21, totalPages: 2 };
  await open();
  await screen.findByText(/First evidence/);
  expect(fetcher.mock.calls.some(([url]) => url.includes("/evidence?"))).toBe(false);
 ''')
s=s.replace('test("evidence pages expose', '''test("shows empty evidence inline without toggles or single-page controls", async () => {
  await open();
  const region = within(await screen.findByRole("region", { name: "Evidence for report 91" }));
  expect(region.getByText("No evidence linked.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^(Show|Hide|Next|Previous) evidence/ })).not.toBeInTheDocument();
});

test("evidence pages expose''')
f.write_text(s)
