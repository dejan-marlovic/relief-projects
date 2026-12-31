from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
f='output/pdf/Riverbend-Final-Report-TRAINING-DRAFT-v2.pdf'
c=Canvas(f,pagesize=(595,842))
c.setTitle("Riverbend | Final narrative and financial report | Draft 2")
navy='#16354B'; teal='#006C68'
def label(x,y,s,size=11,color=navy,bold=False):
 c.setFillColor(color); c.setFont('Helvetica-Bold' if bold else 'Helvetica',size); c.drawString(x,y,s)
def bar(y,h,color):
 c.setFillColor(color);c.rect(42,y,511,h,fill=1,stroke=0)
def page(i,title,sub,stats):
 global y
 bar(794,4,teal)
 label(42,770,'RIVERBEND    /    LEARN-WATER-2026-01',10,teal,True)
 label(385,770,'26 DEC 2026    /    DRAFT  02',10,teal,True)
 label(42,721,title,25,navy,True);label(42,699,sub)
 bar(603,72,'#E6F4F2')
 for j,(a,b) in enumerate(stats):
  label(55+168*j,638,a,17,teal,True);label(55+168*j,617,b,9)
 label(42,33,'FICTIONAL TRAINING ONLY     /     UNSIGNED     /     FOR REVIEW',9,teal,True)
 label(523,33,str(i)+' / 3',10)
 y=565
def section(title,s):
 global y
 label(42,y,title,14,teal,True);y-=21
 for line in simpleSplit(s,'Helvetica',11,510):
  label(42,y,line);y-=16
 y-=19
def end(s):
 print(y);assert y>79
 bar(93,1,'#BEDAD9')
 for j,l in enumerate(simpleSplit(s,'Helvetica',9,508)):label(42,77-j*12,l,9)
 c.showPage()
page(1,'Safe water for Riverbend communities','Final narrative and financial report   /   Learning project   /   Review through 26 December 2026',[('3 of 4','Points reported repaired'),('75 SEK','Net paid to Clearwell'),('3 of 3','Follow-ups completed')])
section('Purpose and reporting period','With support from Demo Northlight Relief Fund, the Riverbend team and Demo Clearwell Field Cooperative aim to restore water points and keep repair services available. The original plan runs from November 2026 through April 2027. The actual end date remains unconfirmed.')
section('What the repair count tells us','The latest cumulative entry reports three distinct water points repaired through 15 November, or 75% of the current target. The indicator period ends on 31 December 2026. A period-end count is still needed. The records do not establish continuous service, water quality or actual reach against the planning estimates of 12 volunteers trained and about 300 households reached.')
section('Field visit and subsequent action','On 1–2 December, Demo Mira Manager reviewed reported repairs with Clearwell. The accepted travel report documents that discussion. The team has since agreed on backup cover and completed the purchasing, expenditure reporting and technical support follow-ups. Page 3 describes the handover and remaining checks.')
section('Before submission','Northlight requires one narrative and financial report within 30 days of project end. Confirm the end date, reconcile results and finances, and retain the submitted version. This update replaces the 24 December draft for review. Donor acceptance and administrative closure remain separate decisions.')
end('Sources / Project #1084000004 and planning memo • Indicator #1064000005 • Field visit report v1 and travel #1082000005 • Northlight agreement v1, section 03 • Follow-up register.')
page(2,'Funding and payments','Financial position   /   Swedish kronor   /   Recorded movements for transaction 1097000004',[('100 SEK','Gross received'),('25 SEK','Returned to Northlight'),('75 SEK','Net retained')])
for i,row in enumerate([['Recorded movement','Gross','Returned','Net'],['Northlight to project   /   TX 1097000004','100','25','75'],['Project to Clearwell   /   PO 1049000005','100','25','75']]):
 bar(y-8,26,navy if not i else '#F0F5F7')
 for x,s in zip([52,350,410,510],row):label(x,y,s,10,'white' if not i else navy,not i)
 y-=28
y-=12
section('How the two returns balance','Clearwell returned SEK 25 of the SEK 100 payment for repair materials. The project returned SEK 25 to Northlight. Each corrected return counts once. Net retained and net paid both equal SEK 75, leaving a difference of zero for this transaction alone.')
section('Funding limits and the older order','The training ceiling of SEK 1,100 covers materials (900) and technical support (200). The broader SEK 10,000 reporting budget is a planning figure. Transaction 1097000003 shows 1,000 approved without a recorded receipt. Order 1049000004 shows zero paid, an unavailable recipient and no commitment comparison. Verify the original currency, recipient and obligation before combining figures or treating the order as settled.')
section('Evidence still needed','Reconcile the booked order and combined evidence with partner statements, invoices and delivery records. Check the transfer reference RIVERBEND-DEMO-RETURN-01. Report any undisbursed award separately. The cash balance alone cannot establish cost eligibility.')
end('Sources / Transaction export dated 24 December • Payment and return histories • Financial attention details • Northlight agreement v1, sections 01–05 • Clearwell agreement v1, sections 02–03.')
page(3,'Evidence and handover','Changes since Draft 1   /   Clearwell responsibilities and remaining checks',[('Low','Likelihood of repair delay'),('High','Potential impact'),('26 Jan 2027','Next risk review')])
section('Purchasing and expenditure reporting','Both follow-ups are complete. The agreed Version 2 documents cover purchasing responsibilities, retention of supporting records and monthly expenditure reporting. Check the first statement against the agreed timetable and underlying evidence before confirming compliance.')
section('Who responds to a fault','Clearwell logs the site and fault. Demo Sami Reed covers routine faults when the usual technician is absent. Demo Mira Manager coordinates specialist help. Routine requests have a four-working-hour acknowledgement target. Urgent incidents go to the 24-hour duty desk for a callback within 30 minutes. Test the escalation route and record actual response times.')
section('Finding resolved, risk still open','The backup support follow-up is complete and management resolved the finding. The 26 December review reduced likelihood from Medium to Low. Impact remains High because delays could interrupt access to safe water. Review cover on 26 January 2027 or sooner if conditions change.')
section('Outstanding evidence and decisions','The 14 November register lists RB-WP-01 and RB-WP-02 against five planned sites. Obtain the third site log and explain the revised target of four. Avoid adding overlapping counts. The assessment and committee drafts are linked. The assessment remains returned without recorded approval. The checklist records audit assessment and confirmation letter as not applicable. Recheck any written donor requests before closure.')
end('Sources / Repair register v1, report #1063000008 • Finding #1068000003 • Risk review and checklist • Purchasing, monthly reporting and backup technical support arrangements, each v2 • Clearwell agreement v1.')
c.save()
