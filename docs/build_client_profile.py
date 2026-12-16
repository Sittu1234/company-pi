"""Client-facing company profile for Kalpana Traders. No staff logins."""

from pathlib import Path

from reportlab.lib.colors import HexColor, white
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
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(__file__).resolve().parent / "Kalpana-Traders-Client-Profile.pdf"
LOGO = ROOT / "public" / "kalpana-header.png"
KILA = ROOT / "public" / "kila-header.png"

pdfmetrics.registerFont(TTFont("Nirmala", r"C:\Windows\Fonts\Nirmala.ttc", subfontIndex=0))
pdfmetrics.registerFont(TTFont("Nirmala-Bold", r"C:\Windows\Fonts\Nirmala.ttc", subfontIndex=1))

NAVY = HexColor("#0B1F3A")
NAVY_2 = HexColor("#16325C")
GOLD = HexColor("#C4A15A")
INK = HexColor("#1E293B")
MUTED = HexColor("#475569")
LINE = HexColor("#E2E8F0")
CARD = HexColor("#F7F5EF")

PAGE_W, PAGE_H = A4


def S(name, **kw):
    base = dict(fontName="Nirmala", fontSize=10.5, leading=16, textColor=INK, alignment=TA_LEFT)
    base.update(kw)
    return ParagraphStyle(name, **base)


STYLES = {
    "h1": S("h1", fontName="Nirmala-Bold", fontSize=16, leading=22, textColor=NAVY, spaceBefore=4, spaceAfter=4),
    "h2": S("h2", fontName="Nirmala-Bold", fontSize=12, leading=16, textColor=NAVY_2, spaceBefore=6, spaceAfter=2),
    "body": S("body", alignment=TA_JUSTIFY, spaceAfter=6),
    "bullet": S("bullet", fontSize=10.5, leading=15),
    "small": S("small", fontSize=9, leading=13, textColor=MUTED, alignment=TA_CENTER),
    "kicker": S("kicker", fontName="Nirmala-Bold", fontSize=10, leading=13, textColor=GOLD, alignment=TA_CENTER),
    "title": S("title", fontName="Nirmala-Bold", fontSize=26, leading=32, textColor=white, alignment=TA_CENTER),
    "sub": S("sub", fontSize=12, leading=18, textColor=HexColor("#E8EEF6"), alignment=TA_CENTER),
    "th": S("th", fontName="Nirmala-Bold", fontSize=9, leading=12, textColor=white),
    "td": S("td", fontSize=9.5, leading=13, textColor=INK),
    "contact": S("contact", fontName="Nirmala-Bold", fontSize=11, leading=16, textColor=NAVY, alignment=TA_CENTER),
}


def P(text, style="body"):
    return Paragraph(text, STYLES[style])


def bullets(items):
    flow = []
    for item in items:
        flow.append(Paragraph("•  " + item, STYLES["bullet"]))
        flow.append(Spacer(1, 2))
    return flow


def table(headers, rows, widths):
    data = [[Paragraph(h, STYLES["th"]) for h in headers]]
    data += [[Paragraph(c, STYLES["td"]) for c in row] for row in rows]
    tbl = Table(data, colWidths=widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("BACKGROUND", (0, 1), (-1, -1), white),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, CARD]),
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


def draw_cover(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    canvas.setFillColor(GOLD)
    canvas.rect(0, 16 * mm, PAGE_W, 2 * mm, fill=1, stroke=0)
    canvas.setFillColor(HexColor("#D6DEE8"))
    canvas.setFont("Nirmala", 8.5)
    canvas.drawCentredString(PAGE_W / 2, 8 * mm, "National channel partner of SPARS Electric  ·  North India")
    canvas.restoreState()


def draw_page(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, PAGE_H - 12 * mm, PAGE_W, 12 * mm, fill=1, stroke=0)
    canvas.setFillColor(GOLD)
    canvas.rect(0, PAGE_H - 13.2 * mm, PAGE_W, 1.2 * mm, fill=1, stroke=0)
    canvas.setFillColor(white)
    canvas.setFont("Nirmala", 8)
    canvas.drawString(16 * mm, PAGE_H - 7.6 * mm, "Kalpana Traders")
    canvas.drawRightString(PAGE_W - 16 * mm, PAGE_H - 7.6 * mm, "Dealer introduction")
    canvas.setFillColor(HexColor("#F4F7FB"))
    canvas.rect(0, 0, PAGE_W, 11 * mm, fill=1, stroke=0)
    canvas.setFillColor(MUTED)
    canvas.setFont("Nirmala", 8)
    canvas.drawString(16 * mm, 4.5 * mm, "www.kalpanatraders.com")
    canvas.drawRightString(PAGE_W - 16 * mm, 4.5 * mm, str(doc.page))
    canvas.restoreState()


def build():
    doc = BaseDocTemplate(
        str(OUT),
        pagesize=A4,
        title="Kalpana Traders — Dealer introduction",
        author="Kalpana Traders",
    )
    doc.addPageTemplates(
        [
            PageTemplate(id="cover", frames=[Frame(18 * mm, 26 * mm, PAGE_W - 36 * mm, PAGE_H - 46 * mm, id="c")], onPage=draw_cover),
            PageTemplate(id="body", frames=[Frame(16 * mm, 16 * mm, PAGE_W - 32 * mm, PAGE_H - 34 * mm, id="b")], onPage=draw_page),
        ]
    )
    story = []

    if LOGO.exists():
        story.append(Spacer(1, 6 * mm))
        story.append(Image(str(LOGO), width=62 * mm, height=62 * mm, hAlign="CENTER"))
    story.append(Spacer(1, 6 * mm))
    story.append(P("TRUST  ·  QUALITY  ·  GROWTH", "kicker"))
    story.append(Spacer(1, 3 * mm))
    story.append(P("Kalpana Traders", "title"))
    story.append(Spacer(1, 3 * mm))
    story.append(P("EV scooters, lithium batteries<br/>aur LED batteries — ek Noida desk se.", "sub"))
    story.append(Spacer(1, 8 * mm))
    story.append(P("GST-ready quotation, live price list,<br/>aur dealer support. North India.", "sub"))
    story.append(NextPageTemplate("body"))
    story.append(PageBreak())

    story.append(P("Hum kaun hain", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(
        P(
            "Kalpana Traders, SPARS Electric ka North India mein commercial face hai. Hum dealers ke saath EV scooter, lithium battery pack aur LED / inverter battery par kaam karte hain."
        )
    )
    story.append(
        P(
            "Aapko alag-alag vendors ke chakkar nahi lagane. Model, battery specification, GST quotation aur baad ki support — yeh sab ek team se milta hai. Hum launch, follow-up aur dispatch ko ek hi desk par rakhte hain."
        )
    )
    story.append(P("Aapko seedha yeh milta hai", "h2"))
    story.extend(
        bullets(
            [
                "GST ke saath quotation, amount in words aur clear terms.",
                "Same state par CGST + SGST, doosre state par IGST — calculation quotation par likhi hoti hai.",
                "Live dealer price list, taaki rate baar-baar phone par na poochna pade.",
                "Apna order history aur support, dealer portal se.",
                "Warranty aur service ke liye ek hi company, serial number ke saath.",
            ]
        )
    )

    story.append(Spacer(1, 2 * mm))
    story.append(P("Product range", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(P("Roz jo quote hota hai, woh teen range mein hai."))
    story.append(
        table(
            ["Range", "Aap kya confirm karte hain", "Hum kya dete hain"],
            [
                [
                    "EV Scooter",
                    "Model, motor, battery, charger, colour, RTO requirement.",
                    "Ek quotation mein model aur battery option. Registration aur insurance alag se, jab tak quotation mein likha na ho.",
                ],
                [
                    "Lithium pack",
                    "Voltage, Ah, BMS aur connector — application ke hisaab se.",
                    "Signed specification ke mutabiq pack. EV, inverter, solar ya UPS, jo aap select karein.",
                ],
                [
                    "LED / inverter battery",
                    "Stock model, HSN aur quantity.",
                    "Dealer price list aur GST ke saath quotation.",
                ],
            ],
            [32 * mm, 68 * mm, 70 * mm],
        )
    )
    story.append(Spacer(1, 6))
    story.append(
        P(
            "Range, speed aur charging time manufacturer datasheet ke hisaab se hote hain. Asli performance load, road aur battery condition par depend karti hai. Yeh quotation par saaf likha jaata hai.",
            "small",
        )
    )

    story.append(Spacer(1, 3 * mm))
    story.append(P("Aapse kaam kaise hota hai", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(
        table(
            ["Step", "Kya hota hai"],
            [
                ["1. Enquiry", "Call, WhatsApp ya website. Product, city aur GSTIN bata dijiye."],
                ["2. Specification", "Scooter ho to model aur RTO. Battery ho to voltage, Ah, BMS, connector."],
                ["3. Quotation", "QT number ki GST quotation. Validity generally 7 din, jab tak quotation par aur na likha ho."],
                ["4. Payment", "Agreed terms ke hisaab se. Bank details quotation par hoti hain. Prices generally GST ke alawa, jab tak likha na ho."],
                ["5. Dispatch", "Payment aur spec confirm hone ke baad. Freight aur insurance tabhi included hain jab quotation mein likhe hon."],
                ["6. Support", "Serial par warranty. Koi issue ho to service request usi company record mein."],
            ],
            [32 * mm, 138 * mm],
        )
    )

    story.append(PageBreak())
    story.append(P("Dealer portal", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(
        P(
            "Jab aapka dealer account khul jaata hai, aapko alag login milta hai. Yeh office ka software nahi hai. Aap sirf apna hisaab dekhte hain."
        )
    )
    story.extend(
        bullets(
            [
                "Apni price list.",
                "Apne quotations aur orders, PDF ke saath.",
                "Support ticket, agar product par sawal ho.",
                "Doosre dealer ka rate ya order aapko nahi dikhta.",
            ]
        )
    )
    story.append(
        P(
            "Portal ki invite aapke registered mobile ya email par aati hai. Login details is letter mein nahi hain — woh aapke account ke saath alag se share hoti hain."
        )
    )

    story.append(P("Jo hum promise karte hain, aur jo nahi", "h2"))
    story.append(
        table(
            ["Hum karte hain", "Quotation par depend karta hai"],
            [
                [
                    "GST-ready quotation aur tax invoice support.",
                    "Freight, loading, insurance — tabhi shamil jab likha ho. Default Ex-Works, Noida.",
                ],
                [
                    "Spec sheet ke mutabiq battery pack.",
                    "Confirmation ke baad spec change par time aur charge badal sakte hain.",
                ],
                [
                    "Warranty, invoice ya warranty card jitni likhi ho.",
                    "Accident, water, overload ya unauthorized repair warranty ke bahar hai.",
                ],
                [
                    "Dispatch ke baad tracking coordination.",
                    "Transporter ko saman dene ke baad transit loss company ki zimmedari nahi, jab tak insurance na li ho.",
                ],
            ],
            [78 * mm, 92 * mm],
        )
    )
    story.append(Spacer(1, 6))
    story.append(
        P(
            "Dispute ka jurisdiction Gautam Buddha Nagar (Greater Noida), Uttar Pradesh hai. Poori terms har quotation ke saath jaati hain. Yeh profile un terms ki jagah nahi hai."
        )
    )

    story.append(Spacer(1, 4 * mm))
    story.append(P("Baat kahan karein", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))

    logos = []
    if LOGO.exists():
        logos.append(Image(str(LOGO), width=28 * mm, height=28 * mm))
    if KILA.exists():
        logos.append(Image(str(KILA), width=22 * mm, height=22 * mm))
    if logos:
        story.append(Table([[*logos]], colWidths=[36 * mm, 36 * mm], hAlign="LEFT"))
        story.append(Spacer(1, 3 * mm))

    story.append(P("Kalpana Traders", "contact"))
    story.append(Spacer(1, 2 * mm))
    story.append(P("C-77, Sector-63A, Chautpur, Uttar Pradesh 201306", "small"))
    story.append(Spacer(1, 1 * mm))
    story.append(P("Phone  9289975453", "small"))
    story.append(P("Email  hrbp@kalpanatraders.com", "small"))
    story.append(P("Web  www.kalpanatraders.com", "small"))
    story.append(Spacer(1, 2 * mm))
    story.append(P("GSTIN  09BUUPK1450R1ZQ", "small"))
    story.append(Spacer(1, 4 * mm))
    story.append(
        P(
            "Sales enquiry isi number aur email par bhej dein. Quotation mein product, quantity, city aur GSTIN likh dijiye — reply usi thread mein aayega.",
            "body",
        )
    )
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceBefore=2, spaceAfter=6))
    story.append(P("Trust  ·  Quality  ·  Growth", "kicker"))

    doc.build(story)
    print(OUT)


if __name__ == "__main__":
    build()
