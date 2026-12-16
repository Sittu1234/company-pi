"""Full system brief for the MD. No demo passwords."""

from pathlib import Path

from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_JUSTIFY
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    HRFlowable,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

OUT = Path(__file__).resolve().parent / "MSKP-Technologies-SPARS-ERP-MD-Brief.pdf"
pdfmetrics.registerFont(TTFont("Nirmala", r"C:\Windows\Fonts\Nirmala.ttc", subfontIndex=0))
pdfmetrics.registerFont(TTFont("Nirmala-Bold", r"C:\Windows\Fonts\Nirmala.ttc", subfontIndex=1))

NAVY = HexColor("#0B1F3A")
GOLD = HexColor("#C4A15A")
INK = HexColor("#1E293B")
MUTED = HexColor("#475569")
LINE = HexColor("#E2E8F0")
CARD = HexColor("#F7F5EF")
PAGE_W, PAGE_H = A4
COMPANY = "MSKP Technologies"


def S(name, **kw):
    base = dict(fontName="Nirmala", fontSize=10, leading=14.5, textColor=INK)
    base.update(kw)
    return ParagraphStyle(name, **base)


ST = {
    "h1": S("h1", fontName="Nirmala-Bold", fontSize=15, leading=20, textColor=NAVY, spaceBefore=2, spaceAfter=3),
    "h2": S("h2", fontName="Nirmala-Bold", fontSize=11.5, leading=15, textColor=HexColor("#16325C"), spaceBefore=6, spaceAfter=2),
    "body": S("body", alignment=TA_JUSTIFY, spaceAfter=5),
    "th": S("th", fontName="Nirmala-Bold", fontSize=8, leading=11, textColor=white),
    "td": S("td", fontSize=8.2, leading=11.2, textColor=INK),
    "kicker": S("kicker", fontName="Nirmala-Bold", fontSize=11, leading=14, textColor=GOLD, alignment=1),
    "title": S("title", fontName="Nirmala-Bold", fontSize=24, leading=30, textColor=white, alignment=1),
    "sub": S("sub", fontSize=12, leading=18, textColor=HexColor("#E8EEF6"), alignment=1),
}


def P(text, style="body"):
    return Paragraph(text, ST[style])


def grid(headers, rows, widths):
    data = [[Paragraph(h, ST["th"]) for h in headers]]
    data += [[Paragraph(c, ST["td"]) for c in row] for row in rows]
    tbl = Table(data, colWidths=widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, CARD]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 3.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
                ("GRID", (0, 0), (-1, -1), 0.25, LINE),
                ("LINEBELOW", (0, 0), (-1, 0), 1.3, GOLD),
            ]
        )
    )
    return tbl


def draw_cover(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    canvas.setFillColor(GOLD)
    canvas.rect(0, PAGE_H - 14 * mm, PAGE_W, 14 * mm, fill=1, stroke=0)
    canvas.setFillColor(NAVY)
    canvas.setFont("Nirmala-Bold", 11)
    canvas.drawCentredString(PAGE_W / 2, PAGE_H - 8.5 * mm, COMPANY)
    canvas.setFillColor(GOLD)
    canvas.rect(0, 16 * mm, PAGE_W, 2 * mm, fill=1, stroke=0)
    canvas.setFillColor(HexColor("#D6DEE8"))
    canvas.setFont("Nirmala", 8.5)
    canvas.drawCentredString(PAGE_W / 2, 8 * mm, "For the Managing Director  ·  December 2026")
    canvas.restoreState()


def draw_page(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, PAGE_H - 12 * mm, PAGE_W, 12 * mm, fill=1, stroke=0)
    canvas.setFillColor(GOLD)
    canvas.rect(0, PAGE_H - 13.2 * mm, PAGE_W, 1.2 * mm, fill=1, stroke=0)
    canvas.setFillColor(white)
    canvas.setFont("Nirmala-Bold", 9)
    canvas.drawString(14 * mm, PAGE_H - 7.6 * mm, COMPANY)
    canvas.setFont("Nirmala", 8)
    canvas.drawRightString(PAGE_W - 14 * mm, PAGE_H - 7.6 * mm, "SPARS ERP  ·  full system")
    canvas.setFillColor(HexColor("#F4F7FB"))
    canvas.rect(0, 0, PAGE_W, 11 * mm, fill=1, stroke=0)
    canvas.setFillColor(MUTED)
    canvas.setFont("Nirmala", 8)
    canvas.drawString(14 * mm, 4.5 * mm, "Kalpana Traders")
    canvas.drawRightString(PAGE_W - 14 * mm, 4.5 * mm, str(doc.page))
    canvas.restoreState()


def build():
    doc = BaseDocTemplate(str(OUT), pagesize=A4, title="SPARS ERP — MD system brief", author=COMPANY)
    doc.addPageTemplates(
        [
            PageTemplate(id="cover", frames=[Frame(16 * mm, 28 * mm, PAGE_W - 32 * mm, PAGE_H - 54 * mm, id="c")], onPage=draw_cover),
            PageTemplate(id="body", frames=[Frame(12 * mm, 16 * mm, PAGE_W - 24 * mm, PAGE_H - 34 * mm, id="b")], onPage=draw_page),
        ]
    )
    story = []
    story.append(Spacer(1, 16 * mm))
    story.append(P("SYSTEM BRIEF", "kicker"))
    story.append(Spacer(1, 4 * mm))
    story.append(P("SPARS ERP", "title"))
    story.append(Spacer(1, 4 * mm))
    story.append(P("Kalpana Traders ka poora office system.<br/>Lead se service tak, ek software.", "sub"))
    story.append(Spacer(1, 8 * mm))
    story.append(P("Managing Director ke liye.<br/>Saare modules aur unke features.", "sub"))
    story.append(NextPageTemplate("body"))
    story.append(PageBreak())

    story.append(P("1. Yeh system kya hai", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=6))
    story.append(P(
        "Kalpana Traders, SPARS Electric ka North India channel partner hai. Kaam EV scooter, lithium battery aur LED / inverter battery ka hai. SPARS ERP usi company ka operating system hai: enquiry, call, quotation, payment, stock, purchase, staff, warranty aur dealer portal — alag Excel ki jagah ek login."
    ))
    story.append(P(
        "Har user ko sirf apna hissa dikhta hai. MD ko numbers dikhte hain. Sales ko apni lead aur quotation. Accounts ko payment aur stock. Dealer ko sirf apna order. Jo badla jaata hai, activity log mein reh jaata hai."
    ))
    story.append(grid(
        ["Cheez", "Detail"],
        [
            ["Company", "Kalpana Traders, C-77, Sector-63A, Chautpur, Uttar Pradesh 201306"],
            ["Products", "EV scooter, lithium packs, LED / inverter batteries"],
            ["Office contact", "9289975453  ·  hrbp@kalpanatraders.com  ·  www.kalpanatraders.com"],
            ["GSTIN", "09BUUPK1450R1ZQ"],
            ["Document numbers", "Lead LD, quotation QT, purchase PO, GRN, stock STK, receipt RCT, leave LV, warranty WC, service SRV, task TSK"],
        ],
        [32 * mm, 150 * mm],
    ))

    story.append(P("2. Kaun kya dekhta hai", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=6))
    story.append(grid(
        ["Role", "System mein uska kaam"],
        [
            ["MD", "Company KPIs, sales team, targets, pipeline aur reports. Roz ki entry nahi."],
            ["Admin", "Poori company: users, settings, logs, sab modules."],
            ["Sales Manager", "Lead assign, team performance, pipeline, targets."],
            ["Sales", "Apni leads, calls, dealers, quotations aur payments."],
            ["Counselling", "Nayi enquiry ki pehli call, GST aur city, phir sales ko dena."],
            ["Digital Marketing", "Campaigns, Excel se lead upload, source analytics."],
            ["Accountant", "Saari quotations, payments, stock, purchase, vendors, reports."],
            ["HR", "Employee file, leave, attendance, payroll."],
            ["Technician", "Warranty aur service tickets."],
            ["Dealer", "Alag portal: apni price list, apni PI, ticket, warranty. Staff data nahi."],
        ],
        [38 * mm, 144 * mm],
    ))

    story.append(PageBreak())
    story.append(P("3. Poori feature list", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=6))
    story.append(P("Neeche woh cheezein hain jo system mein ab maujood hain."))

    story.append(P("Overview", "h2"))
    story.append(grid(
        ["Feature", "Kya karta hai"],
        [
            ["Dashboard", "Aaj ki sale, customers, recent quotations, role ke hisaab se apna view."],
            ["MD Dashboard", "Company-wide KPIs: sale, collection, pending, dealers, stock, open leads, tickets, revenue trend."],
            ["AI Assistant", "Live data se follow-up, top leads, outstanding, low stock aur tickets. Lead number par next step aur WhatsApp / email draft."],
            ["Notifications", "Lead assign, follow-up, import, leave, ticket aur task ki in-app ghanti."],
            ["Dark mode", "Poori staff app par."],
        ],
        [36 * mm, 146 * mm],
    ))

    story.append(P("CRM", "h2"))
    story.append(grid(
        ["Feature", "Kya karta hai"],
        [
            ["Leads", "Add, search, company, mobile, WhatsApp, city, product, source, status, heat."],
            ["Bulk import", "Excel se kai leads. Duplicate mobile par control. Failed rows alag."],
            ["Assignment", "Manager lead ko sales ya counselling ke naam karta hai."],
            ["Pipeline", "New, contacted, interested, follow-up, negotiation, won, lost."],
            ["Follow-ups aur calling", "Due date, overdue, hot leads, call notes."],
            ["Sales team aur targets", "Kisne kitna kiya, mahine ka target."],
            ["Campaigns", "Marketing source aur analytics."],
            ["CRM reports", "Pipeline aur source ke numbers."],
            ["Convert", "Jeeti lead dealer / customer record ban jaati hai."],
        ],
        [36 * mm, 146 * mm],
    ))

    story.append(P("Sales aur quotation", "h2"))
    story.append(grid(
        ["Feature", "Kya karta hai"],
        [
            ["Dealers / customers", "Company, GST, state, mobile, assigned sales."],
            ["Quotation / PI", "Items, quantity, rate, freight, packing, discount. Auto number QT-year-0001."],
            ["GST", "Company aur customer ka state same ho to CGST+SGST, alag ho to IGST."],
            ["PDF", "Logo, tax summary, amount in words, bank, terms, signature block. Tax invoice number alag se."],
            ["Share", "WhatsApp phone link (wa.me) aur email button with PDF. Email tabhi inbox mein jaati hai jab SMTP laga ho."],
            ["Price list", "Dealer rate board, share text."],
        ],
        [36 * mm, 146 * mm],
    ))

    story.append(PageBreak())
    story.append(P("Supply chain", "h2"))
    story.append(grid(
        ["Feature", "Kya karta hai"],
        [
            ["Products", "Code, name, HSN, GST, SKU, image, minimum stock, warranty months, serial flag."],
            ["Inventory", "Warehouse-wise quantity, stock in / out / transfer, serial number, batch."],
            ["Purchase", "Vendor purchase order: draft, submit, approve."],
            ["GRN", "Maal aane par goods receipt. Stock usi warehouse mein badhta hai."],
            ["Vendors", "Supplier record, purchase bill, vendor payment."],
        ],
        [36 * mm, 146 * mm],
    ))

    story.append(P("Finance", "h2"))
    story.append(grid(
        ["Feature", "Kya karta hai"],
        [
            ["Payments", "Receipt number, dealer, invoice, mode, amount. Balance due update."],
            ["Reports", "Daily, monthly aur customer-wise. Sales ko apna, accounts ko poora."],
        ],
        [36 * mm, 146 * mm],
    ))

    story.append(P("People", "h2"))
    story.append(grid(
        ["Feature", "Kya karta hai"],
        [
            ["HR", "Department, employee profile, documents."],
            ["Leave", "CL / SL / EL. Employee request, manager review, admin approval."],
            ["Payroll", "Salary structure, PF, ESI, TDS, payroll run, payslip PDF."],
            ["Attendance", "GPS punch. Office location aur radius. Late arrival note. Header par punch."],
            ["Tasks", "Assign, due date, priority, comments."],
        ],
        [36 * mm, 146 * mm],
    ))

    story.append(P("Service", "h2"))
    story.append(grid(
        ["Feature", "Kya karta hai"],
        [
            ["Warranty", "Serial registration aur claim. Galat serial par claim nahi banta."],
            ["Service center", "Ticket, technician assign, status updates. Dealer portal se bhi ticket aata hai."],
        ],
        [36 * mm, 146 * mm],
    ))

    story.append(P("Company aur control", "h2"))
    story.append(grid(
        ["Feature", "Kya karta hai"],
        [
            ["Public website", "Company intro, products, calendar, careers, dealer register."],
            ["Company calendar", "Events, festivals, holidays."],
            ["Documents", "Folders, files, versions."],
            ["Settings", "Logo, GST, bank, terms, email aur WhatsApp message template."],
            ["Permissions", "Employee role aur access."],
            ["Activity log", "Kis user ne record banaya, badla ya email kiya."],
            ["Backup", "Company data ka JSON backup."],
        ],
        [36 * mm, 146 * mm],
    ))

    story.append(PageBreak())
    story.append(P("4. Dealer Portal", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=6))
    story.append(P("Yeh staff app nahi hai. Dealer website se register karta hai, ya admin use login deta hai. Login ke baad sirf apna data."))
    story.append(grid(
        ["Screen", "Dealer kya karta hai"],
        [
            ["Dashboard", "Apne orders ki sankhya, outstanding, khule tickets, warranty claims."],
            ["Products & Catalog", "Product code, naam, MRP, aur catalog PDF."],
            ["Orders & PI", "Apni quotation / tax invoice: number, date, status, total, due, PDF download."],
            ["Support & Warranty", "Complaint ticket. Registered serial par warranty claim."],
        ],
        [40 * mm, 142 * mm],
    ))
    story.append(Spacer(1, 4))
    story.append(P("Doosre dealer ka rate, order, staff attendance aur salary is portal par nahi khulte. PDF download sirf usi dealer ki file par chalta hai."))

    story.append(P("5. Ek deal ka rasta", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=6))
    story.append(grid(
        ["Step", "System mein kya hota hai"],
        [
            ["1. Lead", "Call, campaign, website ya Excel. Number LD-year-0001. Owner assign."],
            ["2. Call", "Counselling GST aur city leti hai. Follow-up date aur note save."],
            ["3. Pipeline", "Stage badalta hai. Hot lead aur overdue alag dikhte hain."],
            ["4. Dealer", "Jeeti lead customer record ban jaati hai."],
            ["5. Quotation", "GST PDF, terms, bank, amount in words."],
            ["6. Payment", "Receipt. Outstanding kam."],
            ["7. Stock", "Godown check. Kam ho to purchase order, maal aane par GRN."],
            ["8. After sales", "Serial par warranty. Complaint par service ticket."],
        ],
        [28 * mm, 154 * mm],
    ))

    story.append(P("6. MD ko seedha kya milta hai", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=6))
    story.append(P("MD login par MD Dashboard aur CRM reports hain: aaj aur mahine ki sale, collection, pending payment, active dealers, stock, open leads, open tickets, team performance aur targets. AI Assistant se follow-up aur outstanding ek sawal mein poochha ja sakta hai. Data entry sales aur accounts karti hai."))

    story.append(P("7. Abhi system mein yeh nahi hai", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=6))
    story.append(P("Yeh list isliye hai taaki demo mein inka claim na ho. Inke bina bhi upar wala system chal raha hai."))
    story.append(grid(
        ["Item", "Aaj ki sthiti"],
        [
            ["WhatsApp Business API", "Server se WhatsApp message nahi jaata. wa.me link phone ka WhatsApp kholta hai, message bhar deta hai."],
            ["Email automation", "Quotation ka Send button aur password-reset email likhe hain. Automatic follow-up mail nahi. SMTP na ho to mail inbox mein nahi jaati."],
            ["Payment gateway", "Razorpay ya card payment nahi. Receipt manually likhi jaati hai. PDF par Scan to Pay ek box hai, QR nahi."],
            ["E-invoice / E-way", "GST portal, IRN ya e-way bill connect nahi. Apni tax invoice PDF aur GST calculation hai."],
            ["Barcode / QR scan", "Camera scan nahi. Warranty serial type hota hai."],
        ],
        [42 * mm, 140 * mm],
    ))

    story.append(KeepTogether([
        P("8. Technology, sirf itna", "h1"),
        HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=6),
        grid(
        ["Hissa", "Stack"],
        [
            ["Screen", "Next.js, React, TypeScript"],
            ["Server", "Django REST, JWT login"],
            ["Database", "PostgreSQL. Local demo SQLite par bhi chal sakta hai."],
            ["PDF", "Quotation, receipt, payslip"],
            ["Hosting", "Vercel (website) + Render (API) + Neon (database). Photos Cloudinary."],
        ],
        [32 * mm, 150 * mm],
        ),
        Spacer(1, 6),
        HRFlowable(width="100%", thickness=1, color=GOLD, spaceBefore=2, spaceAfter=4),
        P("Kalpana Traders ka har dealer, har quotation aur har follow-up ek system mein hai — SPARS ERP. Yeh brief MD ke saath share karne ke liye hai."),
    ]))

    doc.build(story)
    print(OUT)


if __name__ == "__main__":
    build()
