from pathlib import Path
import re
def update(path,fn):
 p=Path('src')/path
 raw=p.read_bytes()
 s=raw.decode().replace('\r\n','\n')
 t=fn(s)
 assert s!=t,path
 p.write_bytes(t.replace('\n','\r\n' if b'\r\n' in raw else '\n').encode())
def button(s):
 s=s.replace('import { FiPlus,','import { FiChevronRight, FiPlus,')
 s=s.replace('children, className, editorBlocked = false','children, className, iconOnly = false, editorBlocked = false').replace('const match = !selectionControl','const match = !iconOnly && !selectionControl').replace('const close = !selectionControl','const close = !iconOnly && !selectionControl')
 assert 'iconOnly = false' in s
 return s.replace('export default ActionButton;', '''// Only for expanding a record in place. Keep the action name available to
// assistive technology and as a hover hint even when other editors block it.
export function RecordToggle({ expanded, children, ...props }) {
  return <ActionButton type="button" {...props} iconOnly className={styles.recordToggle}
    title={children} aria-expanded={expanded}>
    <FiChevronRight aria-hidden="true" focusable="false" />
    <span className={styles.toggleLabel}>{children}</span>
  </ActionButton>;
}

export default ActionButton;''')
update('components/ActionButton/ActionButton.jsx',button)
def imp(s):
 return s.replace('import ActionButton from','import ActionButton, { RecordToggle } from')
for page in ('Results','Travel','Management'):
 def records(s):
  def replace(m):
   props,mode,label=m.groups()
   if mode=='open':
    label='{`'+label.replace('{','$'+'{')+'`}'
   return '<RecordToggle expanded={'+('true' if mode=='close' else 'false')+'}'+props+'>'+label+'</RecordToggle>'
  s,n=re.subn(r'<ActionButton( [^<]*?)><RecordIcon type="(open|close)" />(Open (?:indicator|request|record) #[^<]+|Close (?:indicator|request|record))</ActionButton>',replace,s)
  assert n==2 and 'import ActionButton from' in s,page
  return imp(s)
 update('pages/'+page+'/'+page+'.jsx',records)
update('pages/Documents/Documents.js',lambda s: imp(s).replace('<ActionButton type="button" className={styles.downloadLink} disabled={saving} {...openProps}>Version history</ActionButton>', '<RecordToggle expanded={false} disabled={saving} {...openProps}>Version history</RecordToggle>'))
update('components/DocumentVersions/DocumentVersions.jsx',lambda s:imp(s).replace('import RecordIcon from "../../components/RecordIcon/RecordIcon";\n','').replace('<ActionButton type="button" className={styles.downloadLink} disabled={busy} onClick={() => { if (confirmDiscardUnsavedChanges()) onClose(); }}><RecordIcon type="close" />Close history</ActionButton>', '<RecordToggle expanded disabled={busy} onClick={() => { if (confirmDiscardUnsavedChanges()) onClose(); }}>Close history</RecordToggle>'))
update('pages/Organizations/Organization/Organization.js',lambda s:imp(s).replace('<ActionButton type="button" aria-expanded={open}', '<RecordToggle expanded={open}').replace('"Hide details" : "Show details"}</ActionButton>', '"Hide details" : "Show details"}</RecordToggle>'))
for f,what in [('Transactions/Transaction/Transaction.js','allocations'),('PaymentsOrders/PaymentOrder/PaymentOrder.jsx','lines')]:
 def financial(s):
  i=s.index('title={expanded ? "Hide '+what)
  a=s.rindex('<ActionButton',0,i)
  b=s.index('</ActionButton>',i)+len('</ActionButton>')
  start=s[a:i].replace('<ActionButton','<RecordToggle expanded={expanded}')
  start=re.sub(r'\n +(?:type="button"|className=\{styles.iconCircleBtn\})','',start)
  return imp(s[:a]+start.rstrip()+'>{expanded ? "Hide '+what+'" : "Show '+what+'"}</RecordToggle>'+s[b:]).replace('  FiChevronUp,\n','').replace('  FiChevronDown,\n','')
 update('pages/'+f,financial)
update('styles/global.scss',lambda s:re.sub(r'@keyframes turn-record-chevron \{.*?\n\}', '',re.sub(r'  \[data-workspace-detail\] \.open-record-label::before \{.*?\n  \}', '', re.sub(r'\[data-workspace-detail\] \.open-record-label::before \{.*?\n\}\n','',s,flags=re.S),flags=re.S),flags=re.S))
