"""Build a Hindi project-explanation PDF for Kalpana Traders SPARS ERP."""

from pathlib import Path

from reportlab.lib.colors import Color, HexColor, white
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    HRFlowable,
    Image,
    KeepTogether,
    ListFlowable,
    ListItem,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(__file__).resolve().parent / "Kalpana-Traders-SPARS-ERP-Guide.pdf"
LOGO = ROOT / "public" / "kalpana-header.png"

pdfmetrics.registerFont(TTFont("Nirmala", r"C:\Windows\Fonts\Nirmala.ttc", subfontIndex=0))
pdfmetrics.registerFont(TTFont("Nirmala-Bold", r"C:\Windows\Fonts\Nirmala.ttc", subfontIndex=1))

NAVY = HexColor("#0B1F3A")
NAVY_2 = HexColor("#16325C")
GOLD = HexColor("#C4A15A")
INK = HexColor("#1E293B")
MUTED = HexColor("#475569")
LINE = HexColor("#E2E8F0")
SOFT = HexColor("#F8FAFC")
CARD = HexColor("#F4F7FB")

PAGE_W, PAGE_H = A4


def S(name, **kw):
    base = dict(fontName="Nirmala", fontSize=10.5, leading=16, textColor=INK, alignment=TA_LEFT)
    base.update(kw)
    return ParagraphStyle(name, **base)


STYLES = {
    "h1": S("h1", fontName="Nirmala-Bold", fontSize=16, leading=22, textColor=NAVY, spaceBefore=8, spaceAfter=6),
    "h2": S("h2", fontName="Nirmala-Bold", fontSize=12.5, leading=17, textColor=NAVY_2, spaceBefore=8, spaceAfter=3),
    "body": S("body", alignment=TA_JUSTIFY, spaceAfter=6),
    "bullet": S("bullet", fontSize=10.5, leading=15, leftIndent=2),
    "small": S("small", fontSize=9, leading=13, textColor=MUTED),
    "cover_kicker": S("cover_kicker", fontName="Nirmala-Bold", fontSize=11, leading=14, textColor=GOLD, alignment=TA_CENTER),
    "cover_title": S("cover_title", fontName="Nirmala-Bold", fontSize=28, leading=34, textColor=white, alignment=TA_CENTER),
    "cover_sub": S("cover_sub", fontSize=12, leading=18, textColor=HexColor("#E8EEF6"), alignment=TA_CENTER),
    "script": S("script", fontSize=10.5, leading=16, textColor=INK, backColor=SOFT, borderPadding=6),
    "th": S("th", fontName="Nirmala-Bold", fontSize=9, leading=12, textColor=white),
    "td": S("td", fontSize=9, leading=12, textColor=INK),
    "footer": S("footer", fontSize=8, leading=10, textColor=HexColor("#94A3B8")),
}


def P(text, style="body"):
    return Paragraph(text, STYLES[style])


def bullets(items):
    flow = []
    for item in items:
        flow.append(Paragraph("•  " + item, STYLES["bullet"]))
        flow.append(Spacer(1, 2))
    return flow


def section(title, paragraphs, points=None):
    block = [P(title, "h1"), HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8)]
    for para in paragraphs:
        block.append(P(para))
    if points:
        block.extend(bullets(points))
    return block


def table(headers, rows, col_widths):
    head = [Paragraph(h, STYLES["th"]) for h in headers]
    data = [head] + [[Paragraph(c, STYLES["td"]) for c in row] for row in rows]
    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), white),
                ("BACKGROUND", (0, 1), (-1, -1), white),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, CARD]),
                ("FONTNAME", (0, 0), (-1, -1), "Nirmala"),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("GRID", (0, 0), (-1, -1), 0.3, LINE),
                ("LINEBELOW", (0, 0), (-1, 0), 1.5, GOLD),
            ]
        )
    )
    return tbl


def draw_later(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, PAGE_H - 12 * mm, PAGE_W, 12 * mm, fill=1, stroke=0)
    canvas.setFillColor(GOLD)
    canvas.rect(0, PAGE_H - 13.2 * mm, PAGE_W, 1.2 * mm, fill=1, stroke=0)
    canvas.setFillColor(white)
    canvas.setFont("Nirmala", 8)
    canvas.drawString(16 * mm, PAGE_H - 7.6 * mm, "Kalpana Traders  ·  SPARS ERP")
    canvas.drawRightString(PAGE_W - 16 * mm, PAGE_H - 7.6 * mm, "Project explanation guide")
    canvas.setFillColor(HexColor("#F1F5F9"))
    canvas.rect(0, 0, PAGE_W, 12 * mm, fill=1, stroke=0)
    canvas.setFillColor(MUTED)
    canvas.setFont("Nirmala", 8)
    canvas.drawString(16 * mm, 5 * mm, "Internal use  ·  company walkthrough")
    canvas.drawRightString(PAGE_W - 16 * mm, 5 * mm, f"{doc.page}")
    canvas.restoreState()


def draw_cover(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    canvas.setFillColor(GOLD)
    canvas.rect(0, 18 * mm, PAGE_W, 2.2 * mm, fill=1, stroke=0)
    canvas.setFillColor(HexColor("#D6DEE8"))
    canvas.setFont("Nirmala", 9)
    canvas.drawCentredString(PAGE_W / 2, 10 * mm, "December 2026  ·  Kalpana Traders, Noida")
    canvas.restoreState()


def build():
    doc = BaseDocTemplate(
        str(OUT),
        pagesize=A4,
        title="Kalpana Traders — SPARS ERP Project Guide",
        author="Kalpana Traders",
    )
    cover_frame = Frame(18 * mm, 28 * mm, PAGE_W - 36 * mm, PAGE_H - 50 * mm, id="cover")
    body_frame = Frame(16 * mm, 18 * mm, PAGE_W - 32 * mm, PAGE_H - 36 * mm, id="body")
    doc.addPageTemplates(
        [
            PageTemplate(id="cover", frames=[cover_frame], onPage=draw_cover),
            PageTemplate(id="body", frames=[body_frame], onPage=draw_later),
        ]
    )

    story = []
    if LOGO.exists():
        story.append(Spacer(1, 8 * mm))
        story.append(Image(str(LOGO), width=58 * mm, height=58 * mm, hAlign="CENTER"))
    story.append(Spacer(1, 8 * mm))
    story.append(P("COMPANY MANAGEMENT SYSTEM", "cover_kicker"))
    story.append(Spacer(1, 3 * mm))
    story.append(P("SPARS ERP", "cover_title"))
    story.append(Spacer(1, 4 * mm))
    story.append(P("Kalpana Traders ka poora office<br/>ek software mein.", "cover_sub"))
    story.append(Spacer(1, 8 * mm))
    story.append(
        P(
            "Yeh document isliye hai ki aap project ko 5 minute mein<br/>saaf, simple bhaasha mein samjha sako.",
            "cover_sub",
        )
    )
    story.append(NextPageTemplate("body"))
    story.append(PageBreak())

    story += section(
        "1. Pehle yeh 40 second bolo",
        [
            "Kalpana Traders, SPARS Electric ka North India channel partner hai. Hum EV scooter, lithium battery aur LED battery dealers ko bechte hain.",
            "SPARS ERP usi kaam ka software hai. Lead aati hai, sales call karta hai, GST quotation nikalta hai, payment record hota hai, stock update hota hai, aur baad mein warranty ya service ticket bhi isi system mein rehta hai.",
            "Alag-alag Excel, WhatsApp aur register ki jagah ab ek login hai. Har aadmi ko sirf wahi screen dikhti hai jo uske kaam ki hai.",
        ],
    )

    story += section(
        "2. Problem kya thi",
        [
            "Trading business mein kaam ek jagah nahi rukta. Enquiry phone pe aati hai, rate WhatsApp pe jaata hai, quotation alag file mein banta hai, payment kisi aur sheet mein, aur stock godown ke hisaab se.",
            "Isse teen nuksaan hote hain: follow-up chhoot jaata hai, GST calculation galat ho sakti hai, aur MD ko aaj ki sale ya pending kaam ek nazar mein nahi dikhta.",
        ],
        [
            "Lead ka owner clear nahi hota — kaun call karega.",
            "Quotation har baar naya format, GST CGST/SGST ya IGST manually.",
            "Dealer ko apna order dekhne ke liye office phone karna padta hai.",
            "Staff ki attendance aur leave alag register mein.",
        ],
    )

    story += section(
        "3. Solution ek line mein",
        [
            "SPARS ERP company ka operating system hai. Sales, accounts, store, HR aur dealer — sab apne role se login karte hain. Jo likha jaata hai, woh activity log mein reh jaata hai.",
        ],
    )

    story.append(P("4. Kaun kya karta hai", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(
        table(
            ["Role", "Uske screen par kya hai"],
            [
                ["Admin", "Poori company: settings, users, logs, sab modules."],
                ["MD", "Company KPIs. Sales team ka result, targets, reports. Roz ka data entry nahi."],
                ["Sales Manager", "Team ke leads assign karta hai, pipeline aur performance dekhta hai."],
                ["Sales Executive", "Apne leads, calls, follow-up, dealers aur quotations."],
                ["Counselling", "Nayi enquiry ko call karke qualify karta hai, phir sales ko deta hai."],
                ["Digital Marketing", "Campaigns, lead upload, marketing analytics."],
                ["Accountant", "Saari quotations, payments, stock, purchase, vendor aur reports."],
                ["HR", "Employees, leave, attendance aur payroll."],
                ["Technician", "Warranty aur service tickets."],
                ["Dealer", "Apna portal: price list, orders, support. Office ka sidebar nahi dikhta."],
            ],
            [42 * mm, 128 * mm],
        )
    )
    story.append(Spacer(1, 8))
    story.append(
        P(
            "Explain karte waqt bolo: “Software mein 10 tarah ke log hain, lekin har kisi ko poora system nahi dikhta. Dealer ko staff ka data nahi dikhta, sales ko sirf apna kaam dikhta hai.”",
            "small",
        )
    )

    story.append(Spacer(1, 8))
    story.append(P("5. Ek deal shuru se end tak", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(P("Yeh woh kahani hai jo aap board pe ya haath se gin kar samjha sakte ho."))
    steps = [
        ("1. Lead aati hai", "Website, call, campaign ya Excel upload se. System lead number deta hai, jaise LD-2026-0001."),
        ("2. Sahi aadmi ko milti hai", "Manager assignment karta hai. Counselling pehle call karke GST aur city note karta hai."),
        ("3. Follow-up yaad rehta hai", "Next follow-up date, hot leads, aur calling list. Koi lead chupchaap nahi girti."),
        ("4. Pipeline mein stage dikhta hai", "Naya, baat ho rahi hai, quotation, jeet gaya, ya haar gaya. MD ko funnel ek screen pe dikhta hai."),
        ("5. Dealer ban jaata hai", "Lead convert hoti hai. Ab uska customer record, price aur quotation history jud jaati hai."),
        ("6. Quotation / PI", "GST ke saath quotation. Same state par CGST+SGST, doosre state par IGST. PDF mein logo, amount in words, bank aur terms."),
        ("7. Payment", "Advance ya balance receipt number ke saath. Accounts ko outstanding dikhta hai."),
        ("8. Stock aur purchase", "Bechne se pehle godown mein maal hai ya nahi. Kam padne par vendor ko purchase order, maal aane par GRN se stock badhta hai."),
        ("9. Baad ki service", "Serial number pe warranty. Problem aaye to service ticket, technician assign."),
    ]
    for title, text in steps:
        story.append(P(title, "h2"))
        story.append(P(text))

    story.append(PageBreak())
    story += section(
        "6. Modules — simple naam",
        ["Sidebar groups isi order mein samjhao. Naam English mein software pe likhe hain, matlab neeche hai."],
    )
    story.append(
        table(
            ["Group", "Andar kya hai", "Ek line"],
            [
                ["Overview", "Dashboard, MD Dashboard, AI Assistant", "Aaj kya ho raha hai."],
                ["CRM", "Leads, pipeline, follow-up, calling, targets", "Enquiry se deal tak."],
                ["Sales", "Dealers, Quotations, Price list", "Rate aur bill."],
                ["Supply chain", "Products, Inventory, Purchases, Vendors", "Maal kahan hai, kahan se aaya."],
                ["Finance", "Payments, Finance reports", "Paise aaye ya baaki hain."],
                ["People", "HR, Leave, Payroll, Attendance, Tasks", "Staff ka kaam aur salary."],
                ["Service", "Warranty, Service center", "Bechne ke baad ki complaint."],
                ["Company", "Calendar, Public page, Documents, Settings", "Office ki apni cheezein."],
                ["Admin", "CRM settings, permissions, activity logs", "Kaun kya kar sakta hai, kisne kya kiya."],
            ],
            [32 * mm, 78 * mm, 60 * mm],
        )
    )
    story.append(Spacer(1, 8))
    story.append(P("Jo numbers system khud deta hai", "h2"))
    story.append(
        P(
            "Lead LD, purchase order PO, goods receipt GRN, stock move STK, payment receipt RCT, vendor payment VP, leave LV, warranty claim WC, service ticket SRV, task TSK. Quotation ka prefix company settings se aata hai — abhi QT."
        )
    )

    story += section(
        "7. CRM thoda detail mein",
        [
            "CRM is project ka sales ka dil hai. Marketing lead laata hai, counselling pehli baat karti hai, manager assign karta hai, sales follow karta hai.",
        ],
        [
            "All Leads / Add Lead / Bulk Import — ek-ek ya Excel se sau leads.",
            "Pipeline — stage ke hisaab se cards. Deal kahan atki hai.",
            "Follow-ups aur Calling — aaj kisko phone karna hai, hot leads alag.",
            "Sales Team aur Targets — kisne kitna kiya, mahine ka target kya tha.",
            "Campaigns aur Analytics — kaunsa source lead la raha hai.",
            "Reports — manager aur MD ke liye, sirf apni feeling nahi, numbers.",
        ],
    )
    story.append(
        P(
            "AI Sales Assistant ek helper hai. Woh lead ka score aur call/email ka draft bana sakta hai, taaki sales ko khali page na likhna pade. Yeh koi alag paid chatbot nahi hai; kaam rules aur company ke data se hota hai.",
        )
    )

    story.append(PageBreak())
    story += section(
        "8. Quotation aur GST — accounts wale sawal ka jawab",
        [
            "Quotation PDF company ka face hai. Us par Kalpana Traders ka logo, Kila Energy ka mark, address, GST, phone, tagline Trust · Quality · Growth, item table, tax summary, amount in words, bank details, terms aur signature jagah hoti hai.",
            "GST rule simple hai: company ka state aur customer ka state same ho to CGST + SGST. State alag ho to IGST. Freight, packing aur discount bhi line mein aa sakte hain.",
            "PDF WhatsApp link se share hoti hai aur email template se attachment ke saath ja sakti hai.",
        ],
    )

    story += section(
        "9. Stock, purchase aur dealer",
        [
            "Product master mein HSN, GST, SKU, minimum stock aur warranty months rehte hain. EV scooter, lithium pack aur LED battery isi catalog se quote hote hain.",
            "Inventory warehouse-wise hai. Purchase order draft se approve hota hai, maal aane par GRN stock badhata hai. Serial number wale products baad mein warranty se judte hain.",
            "Dealer portal alag login hai. Dealer apni price list, apne orders ka PDF, aur support ticket dekhta hai. Woh doosre dealer ka data nahi khol sakta.",
        ],
    )

    story += section(
        "10. Log aur office",
        [
            "Attendance screen se punch hota hai. Office location aur radius set hai, isliye GPS se pata chalta hai punch office ke paas hua ya nahi. Header par bhi punch ka button hai.",
            "Leave pehle manager dekhta hai, phir admin. Payroll mein salary structure, PF, ESI, TDS aur payslip PDF hai.",
            "Company calendar par festivals aur events. Public website par showroom, products aur career section hai — HR email hrbp@kalpanatraders.com.",
            "Har important change activity log mein jaata hai. Admin baad mein dekh sakta hai kis user ne kya badla.",
        ],
    )

    story.append(PageBreak())
    story.append(P("11. Technology — sirf itna, zyada nahi", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(P("Agar koi poochhe “yeh kis cheez pe bana hai”, yeh table kaafi hai. Code ki file-by-file list mat kholna."))
    story.append(
        table(
            ["Hissa", "Kya use hota hai", "Simple matlab"],
            [
                ["Screen", "Next.js, React, TypeScript", "Jo browser mein dikhta hai."],
                ["Server", "Django REST Framework", "Rules, calculation, permission."],
                ["Database", "PostgreSQL (local demo par SQLite)", "Saara record yahin rehta hai."],
                ["Login", "JWT", "Password ke baad ek token, har request par check."],
                ["PDF", "ReportLab", "Quotation, receipt, payslip."],
                ["Hosting", "Vercel + Render + Neon", "Website, API, aur database alag-alag."],
                ["Photos", "Cloudinary", "Product aur document images."],
            ],
            [32 * mm, 70 * mm, 68 * mm],
        )
    )
    story.append(Spacer(1, 8))
    story.append(
        P(
            "Do hisse hain: browser wala app aur API. App seedha database nahi chhuti. Woh API se maangti hai, API role check karti hai, phir data deti hai. Isliye dealer portal aur staff app same backend use karte hain, alag permission ke saath."
        )
    )

    story += section(
        "12. Analysis — majboot kya hai, aur kya abhi promise mat karo",
        [
            "Project explain karte waqt strength bolo. Agar koi “aur kya bacha hai” poochhe, neeche wale points honestly bolo. Inhe “nahi bana” mat kehna — “agla phase” kaho.",
        ],
    )
    story.append(P("Majboot", "h2"))
    story.extend(
        bullets(
            [
                "Ek company, kai roles, ek hi system. Menu role ke hisaab se kat-ta hai.",
                "Sales ka poora rasta hai: lead, assign, call, pipeline, dealer, quotation, payment.",
                "GST quotation print-ready hai, company branding ke saath.",
                "Stock, purchase, warranty aur service usi product se jude hain.",
                "Dealer ko alag portal hai, staff data mix nahi hota.",
                "Attendance GPS ke saath hai. HR, leave aur payroll staff ke saath jude hain.",
                "MD dashboard numbers ke liye hai, data entry ke liye nahi.",
            ]
        )
    )
    story.append(P("Agla phase — abhi demo mein claim mat karo", "h2"))
    story.extend(
        bullets(
            [
                "WhatsApp ab share link aur email hai. Official WhatsApp Business API template abhi next step hai.",
                "AI draft rules se banta hai. OpenAI/Gemini tab lagega jab key lagani ho.",
                "Biometric machine se attendance, aur 0-30-60-90 ageing ledger, roadmap par hain.",
                "Ek se zyada company ya branch abhi is design ka goal nahi hai.",
            ]
        )
    )

    story.append(PageBreak())
    story.append(P("13. 5 minute ka bolne wala script", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(P("Isko almost waise hi padh sakte ho. Beech mein screen dikha dena."))
    script = [
        "<b>0:00 — Kaun hain hum.</b> Kalpana Traders, SPARS Electric ka channel partner. EV scooter, lithium battery, LED battery. Office Noida side.",
        "<b>0:40 — Problem.</b> Pehle enquiry, rate, quotation, payment aur stock alag-alag jagah the. Follow-up chhoot ta tha.",
        "<b>1:10 — Solution.</b> SPARS ERP ek login hai. Role ke hisaab se screen. Sales apna kaam dekhe, accounts paise, dealer sirf apna order.",
        "<b>2:00 — Live flow.</b> Ek lead kholo. Dikhao assign, follow-up, pipeline. Phir quotation PDF kholo: logo, GST, total, terms.",
        "<b>3:10 — Office ka baaki hissa.</b> Stock, purchase, attendance punch, aur dealer portal ka alag login.",
        "<b>4:10 — Control.</b> MD dashboard par numbers. Activity log mein kaun kya badla. Permission ke bina koi module nahi khulta.",
        "<b>4:40 — Band.</b> Yeh billing software nahi hai. Yeh company chalane ka system hai — lead se service tak.",
    ]
    for line in script:
        story.append(P(line))

    story.append(P("Screen pe yeh order dikhao", "h2"))
    story.extend(
        bullets(
            [
                "Login page — Kalpana Traders logo.",
                "Dashboard — aaj ka summary.",
                "CRM leads → ek lead → pipeline.",
                "Quotations list → ek PDF.",
                "Price list ya inventory — maal ka side.",
                "Attendance — punch, agar GPS wala sawal aaye.",
                "Dealer login — alag, chhota portal. Yahi contrast sabse clear hota hai.",
            ]
        )
    )

    story += section(
        "14. Demo accounts",
        [
            "Yeh sirf local demo seed ke accounts hain. Live server par inhein password samajh kar mat chhodo, aur is PDF ko bahar forward karte waqt yeh page hata dena.",
        ],
    )
    story.append(
        table(
            ["Role", "Email", "Password"],
            [
                ["Admin", "wendy.h@example.net", "Admin@123"],
                ["Sales", "marco.r@example.org", "Sales@123"],
                ["Accounts", "iris.p@example.org", "Accounts@123"],
                ["Marketing", "uma.s@example.org", "Marketing@123"],
                ["Counselling", "hannah.h@example.com", "Counsel@123"],
            ],
            [40 * mm, 80 * mm, 50 * mm],
        )
    )
    story.append(Spacer(1, 8))
    story.append(
        P(
            "Local par backend port 8000 aur app port 3000. Seed command demo customers, products aur quotations bhi bhar deti hai, isliye khali system dikhane ki zaroorat nahi.",
            "small",
        )
    )

    story += section(
        "15. Ek sawal, ek jawab",
        [],
    )
    qa = [
        ("Yeh sirf billing hai?", "Nahi. Billing uska ek hissa hai. Aage CRM hai, peeche stock aur service."),
        ("Excel se kya farak hai?", "Excel mein owner nahi hota. Yahan lead kisi ke naam par hai, reminder hai, aur permission hai."),
        ("Dealer ko hamara rate list kaise milega?", "Dealer portal. Usse staff ki salary ya doosre dealer ka hisaab nahi dikhega."),
        ("GST kaun calculate karta hai?", "System. Customer aur company ka state dekh kar CGST/SGST ya IGST."),
        ("Data kahan rehta hai?", "PostgreSQL. Screen aur server alag hain. Local demo SQLite pe bhi chal sakta hai."),
        ("Mobile se attendance?", "Haan. Punch GPS ke saath, office ke radius ke andar."),
    ]
    for q, a in qa:
        story.append(P(q, "h2"))
        story.append(P(a))

    story.append(Spacer(1, 6))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceBefore=4, spaceAfter=6))
    story.append(
        P(
            "Band karte waqt ek hi line kaafi hai: Kalpana Traders ka har dealer, har quotation aur har follow-up ab ek system mein hai — SPARS ERP.",
        )
    )

    doc.build(story)
    print(OUT)


if __name__ == "__main__":
    build()
