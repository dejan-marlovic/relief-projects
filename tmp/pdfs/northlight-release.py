from pathlib import Path
src=Path('tmp/pdfs/report3.py').read_text(encoding='utf-8-sig').split('def start')[0]
exec(src.replace('Final-Report-TRAINING-DRAFT-v3','Northlight-Funding-Release-TRAINING-v1').replace('Final narrative and financial report | Draft 3','Northlight funding release | Training version 1'))
band(0,0,595,128,navy)
txt(40,34,'DEMO NORTHLIGHT RELIEF FUND',12,True,'white')
txt(404,34,'31 DEC 2026    /    V1',10,True,'white')
txt(40,79,'Confirmation of funding release',25,True,'white')
txt(40,106,'Riverbend    /    LEARN-WATER-2026-01    /    Reference NL-RB-2026-REL-01',11,False,'white')
band(40,146,515,33,'#FDEDD7')
txt(52,167,'FICTIONAL TRAINING ONLY     /     UNSIGNED     /     NO LEGAL EFFECT',10,True,'#813A10')
txt(40,211,'To the Riverbend project team',13,True)
txt(40,231,'Learning – Safe water for Riverbend communities   /   Project #1084000004')
y=266
def paragraph(s):
 global y
 for line in simpleSplit(s,'Helvetica',11.5,508):
  txt(40,y,line,11.5)
  y+=17
 y+=15
paragraph('Under the donor funding agreement dated 24 December 2026, we confirm that the original currency of funding transaction #1097000003 was Swedish kronor (SEK). Northlight did not disburse any part of the SEK 1,000 approved for this transaction.')
band(40,325,515,68,'#E6F4F2')
for x,a,b in [(52,'SEK 1,000','Approved'),(177,'SEK 0','Disbursed'),(294,'SEK 1,000','Released by donor'),(433,'SEK 0','Still payable')]:
 txt(x,355,a,15,True,teal);txt(x,375,b,10)
y=428
paragraph('Effective 31 December 2026, Northlight releases its entire undisbursed commitment of SEK 1,000. This covers SEK 800 for water-point repair materials and SEK 200 for technical support. We will make no further transfer under this transaction. No repayment is due on this undisbursed amount.')
txt(40,y+6,'Separate funding already received',13,True,teal)
y+=29
paragraph('Transaction #1097000004 remains unchanged. Of the SEK 100 disbursed, the project returned SEK 25 to Northlight and retained SEK 75. This release has no effect on that return or on the reporting obligations for the retained funds.')
txt(40,y+6,'Scope of this confirmation',13,True,teal)
y+=29
paragraph('Please retain this letter with the reconciliation and submit the release for independent internal review. Clearwell must separately confirm any outstanding obligation under payment order #1049000004. This letter does not cancel that order, accept the final report or close the project.')
assert y<731,y
txt(40,743,'Grants administration   /   Demo Northlight Relief Fund',11,True)
band(40,777,515,1,teal)
txt(40,804,'SIMULATED DONOR CORRESPONDENCE     /     FINAL TRAINING COPY     /     VERSION 1',9,True,teal)
txt(531,804,'1 / 1',9,True)
c.showPage();c.save()
d=pdf.PdfDocument(f)
d[0].render(scale=.86).to_pil().save('tmp/pdfs/northlight-release.png')
r=pypdf.PdfReader(f)
assert len(r.pages)==1 and all(v in r.pages[0].extract_text() for v in ['1097000003','SEK 1,000','31 December 2026','NO LEGAL EFFECT'])
print(f)
