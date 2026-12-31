from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from reportlab.lib.pagesizes import A4
from pypdf import PdfReader
f='output/pdf/Riverbend-Water-Point-Repair-Record-TRAINING-DRAFT-v2.pdf'
c=Canvas(f,pagesize=A4)
c.setTitle('Riverbend water-point repair record | Draft 2 | Through 15 November 2026')
navy='#143957';teal='#00695F';ink='#203749'
def txt(x,y,s,size=10.6,b=False,color=ink):
 font='Helvetica-Bold' if b else 'Helvetica'
 assert x+c.stringWidth(s,font,size)<550,s
 c.setFont(font,size);c.setFillColor(color);c.drawString(x,y,s)
def box(y,h,color):
 c.setFillColor(color);c.rect(53,y,489,h,fill=1,stroke=0)
def para(y,s):
 for line in simpleSplit(s,'Helvetica',10.6,487):
  txt(54,y,line);y-=15
 return y
box(797,4,teal)
txt(54,775,'RIVERBEND    /    FICTIONAL TRAINING EXAMPLE',10,True,teal)
txt(442,775,'DRAFT    /    V2',10,True,teal)
txt(53,733,'Riverbend water-point repair record',25,True,navy)
txt(54,708,'Reporting period  1–15 November 2026     |     Prepared  26 December 2026',11,True)
for i,(k,v) in enumerate([('Project','Learning – Safe water for Riverbend communities  (#1084000004)'),('Partner','Demo – Clearwell Field Cooperative'),('Indicator','Water points repaired – Riverbend training example  (#1064000005)')]):
 txt(54,676-i*17,k,10.5,True);txt(126,676-i*17,v)
txt(54,603,'Cumulative repair register',15,True,navy)
assert para(581,'Version 1 covered two sites through 14 November (report #1063000008). This update adds the third site identified in the cumulative result through 15 November. Each site counts once.')>535
box(507,28,navy)
for x,s in [(64,'Water-point ID'),(169,'Basis for inclusion'),(495,'Count')]:txt(x,517,s,10,True,'#ffffff')
for i,(a,b) in enumerate([('Reported repaired during 1–14 November.','Carried forward from Version 1.'),('Reported repaired during 1–14 November.','Carried forward from Version 1.'),('Reported repaired by 15 November.','First listed in the 15 November result.')]):
 y=507-48*i
 box(y-48,48,['#EDF4F9','#F7F9FB','#E2F4F0'][i])
 txt(64,y-20,'RB-WP-0'+str(i+1),11,True,teal if i==2 else navy)
 txt(169,y-19,a);txt(169,y-34,b)
 txt(505,y-21,'1',11,True)
box(330,33,navy)
txt(64,342,'Cumulative total   /   Distinct water points reported repaired',11,True,'#ffffff')
txt(504,341,'3',13,True,'#ffffff')
txt(54,295,'How to read the result',14,True,navy)
assert para(273,'The three sites include the two reported earlier. Exclude planned or unfinished work. The project team revised the training target from five to four to match the project plan. The reported count represents 75% of the current target. Earlier reports retain their original targets.')>210
txt(54,189,'Evidence limits',14,True,navy)
assert para(166,'This retrospective training record summarises user reports. No independent repair log, certificate or inspection has been supplied for the third site. Exact repair dates, work details and technician identities remain unverified. These entries do not establish water quality, sustained service or household reach. No partner sign-off or expenditure approval is implied.')>81
box(60,1,'#B3C9D6')
txt(54,41,'RIVERBEND    /    VERSION 2    /    FICTIONAL AND UNSIGNED',9,True,teal)
txt(516,41,'1 / 1',9)
c.save()
s=PdfReader(f).pages[0].extract_text()
assert all(s.count('RB-WP-0'+str(i))==1 for i in [1,2,3])
