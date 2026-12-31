from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from pathlib import Path
import pypdf,pypdfium2 as pdf
from PIL import Image
f='output/pdf/Riverbend-Final-Report-TRAINING-DRAFT-v3.pdf'
c=Canvas(f,pagesize=(595,842))
c.setTitle('Riverbend | Final narrative and financial report | Draft 3')
navy='#12314B'
teal='#00695F'
def txt(x,y,s,size=11,b=False,col=navy):
 font='Helvetica-Bold' if b else 'Helvetica'
 assert x+c.stringWidth(s,font,size)<564,s
 c.setFont(font,size); c.setFillColor(col); c.drawString(x,842-y,s)
def band(x,y,w,h,color):
 c.setFillColor(color); c.rect(x,842-y-h,w,h,fill=1,stroke=0)
def start(n,title,sub,stats):
 global y
 band(0,0,595,128,navy)
 txt(40,32,'RIVERBEND    /    LEARN-WATER-2026-01',10,True,'white')
 txt(410,32,'27 DEC 2026   /   DRAFT 03',10,True,'white')
 txt(40,76,title,24,True,'white')
 txt(40,105,sub,11,False,'white')
 band(40,144,515,65,'#E6F4F2')
 for i,(a,b) in enumerate(stats):
  txt(52+i*172,173,a,18,True,teal);txt(52+i*172,195,b,9.5)
 band(40,783,515,1,teal)
 txt(40,807,'FICTIONAL TRAINING ONLY     /     UNSIGNED     /     FOR REVIEW',9,True,teal)
 txt(529,807,str(n)+' / 3',10,True)
 y=240
def section(title,s):
 global y
 txt(40,y,title,14,True); y+=21
 for l in simpleSplit(s,'Helvetica',11,510):
  txt(40,y,l); y+=15
 y+=15
def table(rows,widths):
 global y
 for i,r in enumerate(rows):
  band(40,y-14,515,25,navy if not i else ('#F1F5F8' if i%2 else '#E6F4F2'))
  for x,t in zip(widths,r):txt(x,y+2,t,10,not i,'white' if not i else navy)
  y+=25
 y+=17
def finish(s):
 print(y);assert y<753
 for i,l in enumerate(simpleSplit('Sources   /   '+s,'Helvetica',9,510)):txt(40,750+i*12,l,9,False,teal)
 c.showPage()
start(1,'Safe water for Riverbend communities','Final narrative and financial report   /   Learning project   /   Review through 27 December 2026',[('4 of 4','Water points reported repaired'),('75 SEK','Net paid to Clearwell'),('3 of 3','Follow-ups completed')])
section('Project scope','Demo Northlight Relief Fund supports the Riverbend team and Demo Clearwell Field Cooperative in restoring water points and arranging maintenance. The original plan runs from November 2026 through April 2027. The actual end date remains unconfirmed.')
section('Repair target reached on 23 December','The team revised the target from five to four to match the repair plan. Earlier results retain their original targets. The draft repair registers count each site once. Read the cumulative column from top to bottom without adding the rows.')
table([['Through','Sites added','Result record','Register','Cumulative'],['14 Nov 2026','RB-WP-01 and RB-WP-02','#1063000009','v1','2'],['15 Nov 2026','RB-WP-03','#1063000010','v2','3'],['23 Dec 2026','RB-WP-04','#1063000011','v3','4']],[48,126,270,376,477])
section('What the evidence supports','The four reported repairs meet the current target. Confirm the count when the indicator period ends on 31 December 2026. No independent inspection or repair certificate accompanies the register. Water quality and sustained service remain unverified. Training 12 volunteers and reaching about 300 households remain planning estimates until separate records confirm actual participation.')
section('Field visit','Demo Mira Manager reviewed repairs with Clearwell on 1–2 December. The accepted travel report documents that discussion. The fourth repair was reported after the visit.')
finish('Project #1084000004 and planning memo  /  Indicator #1064000005  /  Repair register v1–v3  /  Field visit report v1 and travel #1082000005.')
start(2,'Funding and payments','Recorded cash movements   /   Transaction 1097000004 and payment order 1049000005',[('100 SEK','Gross received'),('25 SEK','Returned to Northlight'),('75 SEK','Net retained')])
table([['Recorded movement','Gross (SEK)','Returned (SEK)','Net (SEK)'],['Northlight to project   /   TX 1097000004','100','25','75'],['Project to Clearwell   /   PO 1049000005','100','25','75']],[48,286,376,490])
section('How the two returns balance','Clearwell returned SEK 25 from its materials payment. The project returned SEK 25 to Northlight under reference RIVERBEND-DEMO-RETURN-01. Each corrected return counts once. Net retained equals net paid for this transaction alone. The booked order has combined evidence added after approval. Check it against invoices, delivery records and partner statements to confirm eligible costs.')
section('Older funding transaction 1097000003','The approved 1,000 allocation covers 800 for materials and 200 for technical support. The transaction has no recorded receipt, return or linked supporting document. The remaining amount is unavailable. The history shows no cancellation or replacement.')
section('Related payment order 1049000004','The approved order assigns the same two lines to Clearwell. It shows zero paid, no usable active recipient and no comparison against the commitment. Both records show the same account submitting and approving. Independent review is undocumented. The records alone cannot establish whether funds moved or the obligation remains outstanding.')
section('Finance review before closeout','The agreement ceiling is SEK 1,100 for materials (900) and technical support (200). The SEK 10,000 reporting budget is a planning figure. Verify the older records’ original currency separately from the current SEK setting. Ask an independent reviewer to reconcile bank and partner records with Northlight and Clearwell and document any undisbursed award or outstanding commitment.')
finish('Transaction export, 24 December 2026  /  Funding, payment and return histories  /  Closeout financial warnings  /  Northlight agreement v1, sections 01–05  /  Clearwell agreement v1, sections 02–03.')
start(3,'Evidence and handover','Clearwell responsibilities   /   Residual risk   /   Decisions before closeout',[('Low','Likelihood of repair delay'),('High','Potential impact'),('26 Jan 2027','Next risk review')])
section('Purchasing and expenditure reporting','Both follow-ups are complete. The agreed Version 2 documents cover purchasing responsibilities, retention of supporting records and monthly expenditure reporting. Check the first statement against the timetable and underlying evidence before confirming compliance.')
section('Who responds to a fault','Clearwell logs the site and fault. Demo Sami Reed covers routine faults when the usual technician is absent. Demo Mira Manager coordinates specialist help. Routine requests have a four-working-hour acknowledgement target. Urgent incidents go to the 24-hour duty desk for a callback within 30 minutes. Test the escalation route and record actual response times.')
section('Finding resolved, risk still open','The team completed the backup support follow-up and management resolved the finding. The 26 December review reduced likelihood from Medium to Low. Delays could still disrupt access to safe water. Dejan Marlovic should review availability, response times and cost responsibilities on 26 January 2027 or earlier if conditions change.')
section('Closeout review','The checklist and follow-ups show complete. The linked assessment and committee records remain drafts. The assessment was returned without recorded approval. Confirm how management will address this and recheck donor requests for an audit assessment or confirmation letter. Both are currently marked not applicable. All four financial records were considered. Financial completion remains unassessed.')
section('Submission and acceptance','Northlight requires one narrative and financial report within 30 days of project end. Confirm the end date, reconcile results and finances, and retain the submitted version. Final report acceptance still requires a separate record and evidence before administrative closure. Closure and archive filing remain unrecorded.')
finish('Purchasing, monthly reporting and technical support arrangements v2  /  Finding #1068000003  /  Risk review, 26 December  /  Checklist and closeout review  /  Northlight agreement v1, section 03.')
c.save()
d=pdf.PdfDocument(f)
im=Image.new('RGB',(1080,510),'white')
for i,p in enumerate(d): im.paste(p.render(scale=.60).to_pil(),(360*i,0))
im.save('tmp/pdfs/v3preview.png')
assert len(pypdf.PdfReader(f).pages)==3
