from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from pathlib import Path
p=Path('output/pdf/Riverbend - Water-point repair record - 2026-11-14 - training example v1.pdf')
styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='TitleCustom',fontName='Helvetica-Bold',fontSize=21,leading=25,textColor=colors.HexColor('#173953'),spaceAfter=12))
styles.add(ParagraphStyle(name='TextCustom',fontName='Helvetica',fontSize=10,leading=15,spaceAfter=9))
styles.add(ParagraphStyle(name='SectionCustom',fontName='Helvetica-Bold',fontSize=12,leading=16,textColor=colors.HexColor('#173953'),spaceBefore=13,spaceAfter=7))
def para(t,style='TextCustom'): return Paragraph(t,styles[style])
story=[para('FICTIONAL TRAINING EXAMPLE - DRAFT'),para('Riverbend water-point<br/>repair record','TitleCustom'),para('Version 1 | Scenario reporting date: 14 November 2026<br/>Prepared for the walkthrough: 15 November 2026'),para('<b>Project:</b> Learning - Safe water for Riverbend communities (1084000004)<br/><b>Organisation:</b> Demo - Clearwell Field Cooperative<br/><b>Indicator:</b> Water points repaired - Riverbend training example (1064000005)<br/><b>Report:</b> 1063000008 | Cumulative period: 1-14 November 2026'),para('Purpose and status','SectionCustom'),para('This document supports a software walkthrough of linking an exact document version to a user-reported result. All repair entries below are fictional scenario statements. No field inspection, repair certificate or independent verification has been supplied.'),para('Scenario repair register','SectionCustom')]
rows=[[para('<b>Water-point ID</b>'),para('<b>Training scenario entry</b>'),para('<b>Count</b>')]]
for id in ['RB-WP-01','RB-WP-02']:
 rows.append([para(id),para('Reported as repaired during 1-14 November 2026. Counted once. Exact repair date, work details and technician identity are not established in this example.'),para('1')])
t=Table(rows,colWidths=[95,325,55],hAlign='LEFT')
t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#EAF1F6')),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),9),('RIGHTPADDING',(0,0),(-1,-1),9),('TOPPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),5),('LINEBELOW',(0,0),(-1,-1),0.5,colors.HexColor('#CCD8E1'))]))
story += [t,Spacer(1,12),para('<b>Cumulative reported total: 2 distinct water points.</b><br/>Each identifier is counted once. Planned or unfinished repairs are excluded. This is the full period-to-date total, not an increment to add to another report.'),para('Interpretation and limits','SectionCustom'),para('The training target is at least 5 water points; the reported total of 2 is below that numeric target. Baseline remains unknown. A reported completed repair does not confirm water quality, safe drinking water, sustained functionality or beneficiary reach.'),para('This draft does not approve expenditure, certify work, or imply a signature or review by Clearwell or any named employee. Linking it to the report does not change the report\'s user-reported status.')]
def footer(c,d):
 c.setStrokeColor(colors.HexColor('#CCD8E1')); c.line(60,44,535,44)
 c.setFont('Helvetica',8);c.setFillColor(colors.HexColor('#526878'));c.drawString(60,31,'Riverbend | Fictional training example | Version 1');c.drawRightString(535,31,f'Page {d.page}')
SimpleDocTemplate(str(p),pagesize=(595.28,841.89),rightMargin=60,leftMargin=60,topMargin=40,bottomMargin=58,title='Riverbend - Water-point repair record - training example',author='Relief Projects training walkthrough').build(story,onFirstPage=footer,onLaterPages=footer)
print(p.resolve())

