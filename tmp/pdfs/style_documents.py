from pathlib import Path
import os
root=Path('src')
for p in list(root.rglob('*.jsx'))+list(root.rglob('*.js')):
 if '.test.' in p.name or p.name=='DocumentLabel.jsx': continue
 s=p.read_text(encoding='utf-8'); old=s
 # File names in visible headings, list items and checkbox pickers, never native options.
 import re
 patterns=[r'(<strong>)(\{(?:item|link|doc)\.documentName\})(</strong>)',r'(<span className=\{styles.docName\}>)(\{doc.documentName\})(</span>)',r'(<(?:strong|h4)>)(\{(?:e|row)\.capturedName \|\| `Document #\$\{(?:e|row)\.documentId\}`\} · Version \{(?:e|row)\.versionNumber \?\? "unknown"\})(</(?:strong|h4)>)',r'(<h3>)(\{doc.documentName \|\| "Name unavailable"\} · Document #\{doc.documentId\})(</h3>)']
 for pat in patterns: s=re.sub(pat,lambda m:m[1]+'<DocumentLabel>'+m[2]+'</DocumentLabel>'+m[3],s)
 # Financial evidence lists and budget/closeout evidence rows.
 s=re.sub(r'(<(?:li|p) key=\{(?:doc|d)\.documentId\}>)(\{(?:doc|d)\.(?:documentName|capturedName)(?: \|\| (?:"Name unavailable"|`Document #\$\{d.documentId\}`))?\})',r'\1<DocumentLabel>\2</DocumentLabel>',s)
 # Results and closeout checkbox pickers.
 if p.name in ['ResultsEditor.jsx','ProjectCloseout.jsx','BudgetRevisions.jsx']:
  s=re.sub(r'(/>\s*)(\{d.documentName(?: \|\| `Document #\$\{d.id\}`)?\})',r'\1<DocumentLabel>\2</DocumentLabel>',s)
 # Mixed action/document cards keep action titles as plain text.
 if p.name in ['TravelViews.jsx','ManagementViews.jsx']:
  s=s.replace(': `${row.capturedName || `Document #${row.documentId}`} · Version ${row.versionNumber ?? "unknown"}`}', ': <DocumentLabel>{`${row.capturedName || `Document #${row.documentId}`} · Version ${row.versionNumber ?? "unknown"}`}</DocumentLabel>}')
 if s!=old:
  rel=os.path.relpath(root/'components/DocumentLabel/DocumentLabel',p.parent).replace('\\','/')
  if not rel.startswith('.'): rel='./'+rel
  s='import DocumentLabel from "'+rel+'";\n'+s
  p.write_text(s,encoding='utf-8');print(p)
