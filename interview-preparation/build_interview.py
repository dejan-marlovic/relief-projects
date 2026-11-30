from docx import Document
from docx.shared import Cm, Pt, RGBColor
from pathlib import Path

out = Path(__file__).parent
d = Document()
s = d.sections[0]
s.page_width, s.page_height = Cm(21), Cm(29.7)
s.top_margin = s.bottom_margin = Cm(2)
s.left_margin = s.right_margin = Cm(2.2)
for name in ['Normal', 'Title', 'Subtitle', 'Heading 1', 'Heading 2']:
    st = d.styles[name]
    st.font.name = 'Calibri'
    st.font.color.rgb = RGBColor(0,0,0)
d.styles['Normal'].font.size = Pt(11)
d.styles['Normal'].paragraph_format.space_after = Pt(7)
d.styles['Normal'].paragraph_format.line_spacing = 1.08
d.styles['Title'].font.size = Pt(24)
d.styles['Heading 1'].font.size = Pt(16)
d.styles['Heading 2'].font.size = Pt(12)

def p(t): d.add_paragraph(t)
def h(t): d.add_heading(t, 2)
def note(): p('Mina egna ord och exempel: [Fyll i tillsammans]')

d.add_heading('Intervjuförberedelse för Karolinska', 0)
p('Dejan Marlovic | Systemutvecklare Java | Karolinska Universitetssjukhuset')
p('Vi använder dokumentet för att öva på tydliga svar och välja konkreta exempel inför intervjun. Förslagen nedan är en startpunkt som vi anpassar till dina egna ord. Exempel och resultat fyller vi i tillsammans.')
d.add_heading('Rollen och min bakgrund', 1)
p('Rollen gäller RES, Region Stockholms patientfakturerings- och reskontrasystem. Arbetet omfattar Javautveckling, MS SQL Server, integrationer, batchjobb, testning, driftsättning och förvaltning. Systemet använder Java 17, JSF och JavaScript samt Apache och Tomcat på Windows Server.')
h('Berätta om dig själv')
p('Förslag: Jag har en bakgrund inom Javautveckling, databaser och verksamhetsnära IT. På Centevo arbetade jag med Java och MS SQL Server i ett finansiellt system. På Aurdel arbetade jag med ERP-system, faktureringsflöden, integrationer och incidenthantering. Därefter har jag vidareutvecklat min Java- och Spring-erfarenhet genom utbildning, arbetet på Favvos och mitt eget projekt Relief Projects.')
note()
h('Varför vill du arbeta här')
p('Förslag: Kombinationen av Java, databaser och ekonomiska flöden passar min bakgrund. Jag tycker om att förstå ett system och verksamheten bakom det, lösa problem och förbättra lösningen över tid. Att systemen stödjer en samhällsviktig vårdverksamhet gör rollen särskilt intressant för mig.')
note()
h('Vad kan du bidra med')
p('Utgångspunkt: Koppla teknisk utveckling till förståelse för fakturering, integrationer och förvaltning. Lyft även erfarenhet av frontend inför moderniseringen av webbgränssnittet. Beskriv vad du själv har gjort och skilj det från teamets arbete.')
note()

d.add_page_break()
d.add_heading('Konkreta exempel att förbereda', 1)
p('För varje exempel övar vi på fyra delar: situationen, mitt ansvar, vad jag gjorde och resultatet. Använd faktiska resultat; siffror behövs bara om du minns dem säkert.')
for title, text in [
 ('Centevo och Java med SQL', 'CV anger Java- och SQL-utveckling av rapporter och moduler, MS SQL Server, SQL-procedurer, automatiserade jobb och prototyparbete med ORM. Välj ett verkligt exempel på en rapport, procedur, integration eller ett jobb.'),
 ('Aurdel och verksamhetskritiska flöden', 'CV anger Dynamics AX och Dynamics 365, support för order-, faktura- och logistikflöden, XML-integrationer och incidenthantering. Välj ett konkret problem där du följde informationsflödet och samarbetade med verksamhet eller utvecklare.'),
 ('Favvos och aktuell utveckling', 'CV anger Java och Spring Boot, internationalisering, schemaläggning och tidsluckor, PWA-stöd och UI-komponenter. Välj en funktion där du kan förklara behovet, din lösning och hur den kontrollerades.')]:
    h(title); p(text)
    p('Situation och mitt ansvar: [Fyll i]\nMina åtgärder och tekniska val: [Fyll i]\nResultat och lärdom: [Fyll i]')
h('Följdfrågor att öva på')
p('Hur lokaliserade du felet? Hur testade du lösningen? Vilka alternativ övervägde du? Hur hanterade du risker och kommunikation? Vad skulle du göra annorlunda idag?')

d.add_page_break()
d.add_heading('Teknik och en kort demonstration', 1)
h('Tekniska frågor')
for t in [
 'Java: Hur använder du objektorientering, collections och undantagshantering i praktiken?',
 'SQL Server: Hur felsöker du en långsam fråga? När hjälper index? Hur använder du transaktioner och lagrade procedurer?',
 'Batch och integrationer: Hur upptäcker du ett misslyckat jobb och undviker dubbla behandlingar vid omkörning?',
 'Test och drift: Hur verifierar du en ändring och planerar återställning om något går fel?',
 'Webb: Vilken erfarenhet har du av frontend, och vad behöver du lära dig om deras JSF-lösning?']:
    d.add_paragraph(t, style='List Bullet')
h('Relief Projects som kompletterande exempel')
p('Förslag till en kort demo: Visa projektbeskrivningen, budgeten, en transaktion och en betalorder. Förklara varför en annan användare måste godkänna och hur historik och rapportering stödjer uppföljning. Välj sedan ett tekniskt exempel, exempelvis migrationsrepetitionen på en återställd kopia eller den verifierade driftsättningen.')
p('Beskriv projektet som ett eget system med fiktiva demodata. Var tydlig med AI-stödet i utvecklingen och med vilka beslut, kontroller och delar du själv kan förklara. Skilj godkänd betalorder från en faktiskt genomförd betalning. Projektets MySQL är inte samma databasprodukt som tjänstens MS SQL Server.')
h('Frågor till arbetsgivaren')
for t in ['Vilka är de största tekniska och verksamhetsmässiga utmaningarna i RES idag?', 'Vilka faktureringsprocesser vill ni automatisera först?', 'Hur planerar ni moderniseringen av webbgränssnittet?', 'Hur samarbetar utvecklare, förvaltningsledare och objektspecialister?', 'Vad vill ni att den nya utvecklaren bidrar med under de första sex månaderna?']:
    d.add_paragraph(t, style='List Bullet')
h('Att stämma av när vi övar')
p('Välj ett konkret exempel på .NET-erfarenhet, eftersom det markerades i ansökan men inte beskrivs tydligt i CV. Använd examensbevisets exakta benämning. CV innehåller en äldre demo-adress och säger att miljön är pausad; använd den aktuella länken från senaste lyckade workflow när du delar demon.')
p('Underlag: platsannonsen Systemutvecklare Java till Karolinska Universitetssjukhuset, dina ansökningssvar och förberedelsenoteringar samt ditt svenska CV. Arbetsdokument upprättat 25 oktober 2026.')
d.save(out / 'Intervjuforberedelse_Karolinska.docx')
