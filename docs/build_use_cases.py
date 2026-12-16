"""Use-case PDF. Header company: MSKP Technologies."""

from pathlib import Path

from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_JUSTIFY, TA_LEFT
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

OUT = Path(__file__).resolve().parent / "MSKP-Technologies-Use-Cases.pdf"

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
    base = dict(fontName="Nirmala", fontSize=10, leading=14.5, textColor=INK, alignment=TA_LEFT)
    base.update(kw)
    return ParagraphStyle(name, **base)


ST = {
    "h1": S("h1", fontName="Nirmala-Bold", fontSize=15, leading=20, textColor=NAVY, spaceBefore=2, spaceAfter=3),
    "body": S("body", alignment=TA_JUSTIFY, spaceAfter=5),
    "label": S("label", fontName="Nirmala-Bold", fontSize=8.5, leading=11, textColor=NAVY),
    "value": S("value", fontSize=9.5, leading=13, textColor=INK),
    "th": S("th", fontName="Nirmala-Bold", fontSize=8.5, leading=11, textColor=white),
    "td": S("td", fontSize=8.5, leading=11.5, textColor=INK),
    "kicker": S("kicker", fontName="Nirmala-Bold", fontSize=11, leading=14, textColor=GOLD, alignment=1),
    "title": S("title", fontName="Nirmala-Bold", fontSize=26, leading=32, textColor=white, alignment=1),
    "sub": S("sub", fontSize=12, leading=18, textColor=HexColor("#E8EEF6"), alignment=1),
    "small": S("small", fontSize=8.5, leading=12, textColor=MUTED),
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
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("GRID", (0, 0), (-1, -1), 0.3, LINE),
                ("LINEBELOW", (0, 0), (-1, 0), 1.4, GOLD),
            ]
        )
    )
    return tbl


def use_case(code, name, actor, goal, pre, steps, alternate, result):
    rows = [
        [Paragraph("Use case", ST["label"]), Paragraph(f"<font color='white'><b>{code}  ·  {name}</b></font>", ST["value"])],
        [Paragraph("Kaun", ST["label"]), Paragraph(actor, ST["value"])],
        [Paragraph("Maaksad", ST["label"]), Paragraph(goal, ST["value"])],
        [Paragraph("Pehle yeh ho", ST["label"]), Paragraph(pre, ST["value"])],
        [Paragraph("Mukhya kadam", ST["label"]), Paragraph(steps, ST["value"])],
        [Paragraph("Agar rukawat aaye", ST["label"]), Paragraph(alternate, ST["value"])],
        [Paragraph("Nateeja", ST["label"]), Paragraph(result, ST["value"])],
    ]
    tbl = Table(rows, colWidths=[32 * mm, 138 * mm])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), HexColor("#F3EDE0")),
                ("BACKGROUND", (1, 0), (1, 0), NAVY),
                ("TEXTCOLOR", (1, 0), (1, 0), white),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("BOX", (0, 0), (-1, -1), 0.6, NAVY),
                ("LINEBELOW", (0, 0), (-1, -2), 0.2, LINE),
                ("LINEAFTER", (0, 0), (0, -1), 0.3, LINE),
            ]
        )
    )
    return KeepTogether([tbl, Spacer(1, 7)])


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
    canvas.drawCentredString(PAGE_W / 2, 8 * mm, "SPARS ERP  ·  Kalpana Traders")
    canvas.restoreState()


def draw_page(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, PAGE_H - 12 * mm, PAGE_W, 12 * mm, fill=1, stroke=0)
    canvas.setFillColor(GOLD)
    canvas.rect(0, PAGE_H - 13.2 * mm, PAGE_W, 1.2 * mm, fill=1, stroke=0)
    canvas.setFillColor(white)
    canvas.setFont("Nirmala-Bold", 9)
    canvas.drawString(16 * mm, PAGE_H - 7.6 * mm, COMPANY)
    canvas.setFont("Nirmala", 8)
    canvas.drawRightString(PAGE_W - 16 * mm, PAGE_H - 7.6 * mm, "Use cases")
    canvas.setFillColor(HexColor("#F4F7FB"))
    canvas.rect(0, 0, PAGE_W, 11 * mm, fill=1, stroke=0)
    canvas.setFillColor(MUTED)
    canvas.setFont("Nirmala", 8)
    canvas.drawString(16 * mm, 4.5 * mm, "Kalpana Traders  ·  Dealer Portal")
    canvas.drawRightString(PAGE_W - 16 * mm, 4.5 * mm, str(doc.page))
    canvas.restoreState()


CASES = [
    (
        "UC-01",
        "Nayi lead lena",
        "Digital Marketing, Counselling, Sales, Manager",
        "Enquiry system mein aaye, kisi ke naam par, taaki follow-up chhoot na jaaye.",
        "User login hai. Uske role ko lead add ya upload ki permission hai.",
        "1. Lead form se ek enquiry daalein, ya Excel se bulk import karein.<br/>2. Naam, company, mobile, city, product interest aur source likhein.<br/>3. System lead number deta hai, jaise LD-2026-0001.<br/>4. Manager use sales ya counselling ko assign karta hai.",
        "Mobile pehle se maujood ho to nayi lead duplicate na bane. Galat file upload par import ruk jaata hai, sahi rows alag dikhti hain.",
        "Lead pipeline mein dikhti hai aur assigned person ki list mein aa jaati hai.",
    ),
    (
        "UC-02",
        "Call aur follow-up",
        "Counselling, Sales, Manager",
        "Aaj kisko phone karna hai, yeh clear ho, aur baat ka note reh jaaye.",
        "Lead assign ho chuki hai.",
        "1. Follow-up ya Calling screen kholen.<br/>2. Hot lead alag se dikhti hai.<br/>3. Call ke baad note, agla date aur stage update karein.<br/>4. GST aur city counselling pehli baat mein capture karti hai.",
        "Koi jawab na de to agla follow-up date aage badh jaati hai. Lead lost mark ho to woh active calling list se hat jaati hai.",
        "History lead par rehti hai. Manager dekh sakta hai kaun se call pending hain.",
    ),
    (
        "UC-03",
        "Lead ko dealer banana",
        "Sales, Manager, Admin",
        "Jo enquiry deal ban gayi, uska customer record khul jaaye.",
        "Lead par kaafi baat ho chuki hai aur party dealer ke roop mein aage badhna chahti hai.",
        "1. Lead kholen aur convert karein.<br/>2. Dealer / customer record banta hai: company, contact, GST, state.<br/>3. Agli quotation isi dealer par banti hai.",
        "GST ya address adhoora ho to quotation se pehle complete karna hota hai. State galat ho to baad mein GST split galat nikalega.",
        "Dealer sales list mein aa jaata hai. Portal invite alag se di ja sakti hai.",
    ),
    (
        "UC-04",
        "GST quotation banana",
        "Sales, Admin. Accountant dekhta aur print karta hai.",
        "Dealer ko ek saaf, GST-ready quotation PDF mile.",
        "Dealer aur product catalog maujood hain. Company ka state settings mein hai.",
        "1. New quotation kholen, dealer chunein.<br/>2. Product, quantity, rate, freight, packing ya discount daalein.<br/>3. Same state ho to CGST+SGST, alag state ho to IGST system lagata hai.<br/>4. PDF mein logo, amount in words, bank, terms aur number aata hai. Prefix abhi QT hai.",
        "Dealer ka state khali ho to tax split confirm karke aage badhein. Rate change ho to document save dobara karein.",
        "Dealer ko PDF WhatsApp ya email se ja sakti hai. Wahi number portal ke Orders mein dikhta hai.",
    ),
    (
        "UC-05",
        "Payment record karna",
        "Accountant, Admin. Sales apne dealer ka collection dekh sakta hai.",
        "Advance ya balance receipt ke saath jude, aur outstanding sahi dikhe.",
        "Quotation ya invoice bani hui hai.",
        "1. Payment screen par dealer aur document chunein.<br/>2. Amount, mode aur date daalein.<br/>3. System receipt number deta hai.<br/>4. Balance due kam ho jaata hai.",
        "Amount total se zyada ho to entry rok den ya advance alag receipt se likhein. Galat mode ho to receipt correct karke activity log mein reason rehna chahiye.",
        "Accounts report aur dealer portal dono par due amount update hota hai.",
    ),
    (
        "UC-06",
        "Dealer apna order dekhe",
        "Dealer",
        "Dealer office ko phone kiye bina apni price, quotation aur baaki raqam dekhe.",
        "Dealer account approve hai. Login email company ne di hai.",
        "1. Dealer Portal login kholen. Staff login nahi.<br/>2. Dashboard par orders, outstanding, tickets aur warranty claims dekhein.<br/>3. Products &amp; Catalog par code, naam, MRP aur catalog PDF kholen.<br/>4. Orders &amp; PI par number, date, status, amount, due aur PDF download karein.",
        "Login fail ho to company se access mangain. Screen ka MRP aur quotation ka rate alag ho to quotation PDF maani jaati hai.",
        "Dealer ko sirf apna data dikhta hai. Doosre dealer ka hisaab nahi khulta.",
    ),
    (
        "UC-07",
        "Support ticket aur warranty",
        "Dealer ticket kholta hai. Technician aur Sales us par kaam karte hain.",
        "Bechne ke baad ki complaint ek serial aur ek ticket par rahe.",
        "Product bech chuka hai. Warranty claim ke liye serial registered hona chahiye.",
        "1. Portal par Support &amp; Warranty kholen.<br/>2. Complaint likh kar ticket submit karein.<br/>3. Warranty ke liye serial aur issue daalein.<br/>4. Office ticket assign karta hai aur status badalta hai.",
        "Galat serial par claim nahi banta. Damage, paani, overload ya unauthorized repair warranty ke bahar hai.",
        "Ticket aur claim dealer ke dashboard par ginati mein dikhte hain.",
    ),
    (
        "UC-08",
        "Stock aur purchase",
        "Accountant, Admin",
        "Bechne se pehle maal godown mein ho, aur khareed ka record GRN se stock badhaye.",
        "Product master mein HSN, GST aur minimum stock hai. Kam se kam ek warehouse hai.",
        "1. Inventory par warehouse-wise quantity dekhein.<br/>2. Kam stock par vendor ko purchase order banayein.<br/>3. Order approve hone ke baad maal aane par GRN daalein.<br/>4. Stock us warehouse mein badh jaata hai.",
        "PO approve na ho to GRN se stock nahi badhna chahiye. Galat warehouse chunne par stock usi godown mein jaata hai jahan GRN lagi ho.",
        "Sales ko pata rehta hai maal hai ya order pending hai. Serial wala product baad mein warranty se judta hai.",
    ),
    (
        "UC-09",
        "Attendance punch",
        "Sales, Accountant, HR, Manager, Technician, Admin",
        "Staff ka punch office ke location ke hisaab se record ho.",
        "Office location, latitude, longitude aur radius settings mein hai. User ka phone location de sakta hai.",
        "1. Attendance ya header ka punch dabayein.<br/>2. System GPS lega aur office radius se match karega.<br/>3. Andar hone par punch save hota hai. Din ka status update hota hai.",
        "GPS office se bahar ho to punch reject ya alag status mein jaata hai. Location permission band ho to punch complete nahi hota.",
        "HR aur Admin din ki attendance dekh sakte hain. Yeh dealer portal par nahi dikhti.",
    ),
    (
        "UC-10",
        "MD numbers dekhe",
        "MD, Admin",
        "Roz ki entry kiye bina company ka sales, team aur pending kaam dikhe.",
        "Leads, quotations aur payments system mein aa chuke hain.",
        "1. MD Dashboard kholen.<br/>2. Company KPIs, team performance aur targets dekhein.<br/>3. CRM reports se source aur pipeline confirm karein.",
        "Koi data na ho to numbers zero dikhte hain. Yeh data entry screen nahi hai.",
        "Faisla usi din ke record par hota hai, alag Excel par nahi.",
    ),
]


def build():
    doc = BaseDocTemplate(
        str(OUT),
        pagesize=A4,
        title="MSKP Technologies — Use cases",
        author=COMPANY,
    )
    doc.addPageTemplates(
        [
            PageTemplate(id="cover", frames=[Frame(18 * mm, 28 * mm, PAGE_W - 36 * mm, PAGE_H - 54 * mm, id="c")], onPage=draw_cover),
            PageTemplate(id="body", frames=[Frame(14 * mm, 16 * mm, PAGE_W - 28 * mm, PAGE_H - 34 * mm, id="b")], onPage=draw_page),
        ]
    )
    story = []
    story.append(Spacer(1, 18 * mm))
    story.append(P("USE CASES", "kicker"))
    story.append(Spacer(1, 4 * mm))
    story.append(P("Kaun, kya karta hai,<br/>aur system kya save karta hai.", "title"))
    story.append(Spacer(1, 8 * mm))
    story.append(P("SPARS ERP aur Dealer Portal<br/>Kalpana Traders", "sub"))
    story.append(NextPageTemplate("body"))
    story.append(PageBreak())

    story.append(P("Use case ka matlab", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=6))
    story.append(
        P(
            "Har use case ek kaam hai jo koi user system mein poora karta hai. Neeche das kaam hain jo is software ka roz ka flow hain: enquiry se quotation, payment, dealer portal, stock aur attendance tak."
        )
    )
    story.append(grid(
        ["Code", "Kaam", "Mukhya user"],
        [
            ["UC-01", "Nayi lead lena", "Marketing, counselling, sales"],
            ["UC-02", "Call aur follow-up", "Counselling, sales"],
            ["UC-03", "Lead ko dealer banana", "Sales, manager"],
            ["UC-04", "GST quotation", "Sales, accounts dekhe"],
            ["UC-05", "Payment", "Accountant"],
            ["UC-06", "Dealer apna order dekhe", "Dealer"],
            ["UC-07", "Ticket aur warranty", "Dealer, technician"],
            ["UC-08", "Stock aur purchase", "Accountant, admin"],
            ["UC-09", "Attendance punch", "Staff"],
            ["UC-10", "MD numbers", "MD, admin"],
        ],
        [22 * mm, 78 * mm, 70 * mm],
    ))
    story.append(Spacer(1, 8))
    story.append(P("Kaun system mein aata hai", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=6))
    story.append(
        P(
            "Admin poora system. MD sirf numbers. Manager assign aur team. Sales apni lead aur quotation. Counselling pehli call. Marketing campaign aur upload. Accountant payment, stock aur purchase. HR leave aur payroll. Technician service. Dealer sirf apna portal."
        )
    )

    story.append(PageBreak())
    story.append(P("Use cases", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    for case in CASES:
        story.append(use_case(*case))

    story.append(Spacer(1, 2))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceBefore=2, spaceAfter=4))
    story.append(P(f"{COMPANY}  ·  Kalpana Traders ke SPARS ERP aur Dealer Portal ke use cases.", "small"))

    doc.build(story)
    print(OUT)


if __name__ == "__main__":
    build()
