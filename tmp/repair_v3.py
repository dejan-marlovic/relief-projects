from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from reportlab.lib.pagesizes import A4
from pypdf import PdfReader
f='output/pdf/Riverbend-Water-Point-Repair-Record-TRAINING-DRAFT-v3.pdf'
c=Canvas(f,pagesize=A4)
c.setTitle('Riverbend water-point repair record | Draft 3 | Through 23 December 2026')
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
txt(442,775,'DRAFT    /    V3',10,True,teal)
txt(53,733,'Riverbend water-point repair record',25,True,navy)
txt(54,708,'Reporting period  1 Nov – 23 Dec 2026     |     Prepared  26 December 2026',11,True)
for i,(k,v) in enumerate([('Project','Learning – Safe water for Riverbend communities  (#1084000004)'),('Partner','Demo – Clearwell Field Cooperative'),('Indicator','Water points repaired – Riverbend training example  (#1064000005)')]):
 txt(54,676-i*17,k,10.5,True);txt(126,676-i*17,v)
txt(54,603,'Cumulative repair register',15,True,navy)
assert para(581,'Report #1063000011 adds one site to the three listed in Version 2. Clearwell reported the fourth repair on 23 December. Each water point counts once across the full reporting period.')>535
box(507,28,navy)
for x,s in [(64,'Water-point ID'),(169,'Basis for inclusion'),(495,'Count')]:txt(x,517,s,10,True,'#ffffff')
for i,(date,ref) in enumerate([('during 1–14 November','1063000009')]*2+[('by 15 November','1063000010'),('on 23 December','1063000011')]):
 y=507-43*i
 box(y-43,43,['#EDF4F9','#F7F9FB','#EDF4F9','#E2F4F0'][i])
 txt(64,y-19,'RB-WP-0'+str(i+1),11,True,teal if i==3 else navy)
 txt(169,y-17,'Reported repaired '+date+'.')
 txt(169,y-32,'Result #'+ref,9.5,False,navy)
 txt(505,y-20,'1',11,True)
box(302,33,navy)
txt(64,314,'Cumulative total   /   Distinct water points reported repaired',11,True,'#ffffff')
txt(504,313,'4',13,True,'#ffffff')
txt(54,269,'Target reached   /   4 of 4 water points (100%)',14,True,teal)
assert para(246,'The project team revised the target from five to four to match the repair plan. Earlier reports retain their original targets. This count covers results through 23 December. The indicator period ends on 31 December 2026.')>188
txt(54,168,'Evidence limits',14,True,navy)
assert para(145,'This fictional register summarises reported repairs. No independent inspection or repair certificate has been supplied. The count alone cannot establish water quality, sustained service or household reach. This draft carries no partner sign-off or expenditure approval.')>78
box(60,1,'#B3C9D6')
txt(54,41,'RIVERBEND    /    VERSION 3    /    FICTIONAL AND UNSIGNED',9,True,teal)
txt(516,41,'1 / 1',9)
c.save()
s=PdfReader(f).pages[0].extract_text()
assert all(s.count('RB-WP-0'+str(i))==1 for i in [1,2,3,4])
assert '100%' in s and '1063000011' in s
