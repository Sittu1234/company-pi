"""Client PDF for the dealer portal. Header company: MSKP Technologies."""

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
OUT = Path(__file__).resolve().parent / "MSKP-Technologies-Dealer-Portal.pdf"
LOGO = ROOT / "public" / "kalpana-header.png"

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
COMPANY = "MSKP Technologies"


def S(name, **kw):
    base = dict(fontName="Nirmala", fontSize=10.5, leading=16, textColor=INK, alignment=TA_LEFT)
    base.update(kw)
    return ParagraphStyle(name, **base)


STYLES = {
    "h1": S("h1", fontName="Nirmala-Bold", fontSize=16, leading=22, textColor=NAVY, spaceBefore=2, spaceAfter=4),
    "h2": S("h2", fontName="Nirmala-Bold", fontSize=12, leading=16, textColor=NAVY_2, spaceBefore=7, spaceAfter=2),
    "body": S("body", alignment=TA_JUSTIFY, spaceAfter=6),
    "bullet": S("bullet", fontSize=10.5, leading=15),
    "small": S("small", fontSize=9, leading=13, textColor=MUTED),
    "kicker": S("kicker", fontName="Nirmala-Bold", fontSize=11, leading=14, textColor=GOLD, alignment=TA_CENTER),
    "title": S("title", fontName="Nirmala-Bold", fontSize=26, leading=32, textColor=white, alignment=TA_CENTER),
    "sub": S("sub", fontSize=12, leading=18, textColor=HexColor("#E8EEF6"), alignment=TA_CENTER),
    "th": S("th", fontName="Nirmala-Bold", fontSize=9, leading=12, textColor=white),
    "td": S("td", fontSize=9.5, leading=13, textColor=INK),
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
    canvas.rect(0, PAGE_H - 14 * mm, PAGE_W, 14 * mm, fill=1, stroke=0)
    canvas.setFillColor(NAVY)
    canvas.setFont("Nirmala-Bold", 11)
    canvas.drawCentredString(PAGE_W / 2, PAGE_H - 8.5 * mm, COMPANY)
    canvas.setFillColor(GOLD)
    canvas.rect(0, 16 * mm, PAGE_W, 2 * mm, fill=1, stroke=0)
    canvas.setFillColor(HexColor("#D6DEE8"))
    canvas.setFont("Nirmala", 8.5)
    canvas.drawCentredString(PAGE_W / 2, 8 * mm, "Kalpana Traders  ·  Dealer Portal")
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
    canvas.drawRightString(PAGE_W - 16 * mm, PAGE_H - 7.6 * mm, "Dealer Portal")
    canvas.setFillColor(HexColor("#F4F7FB"))
    canvas.rect(0, 0, PAGE_W, 11 * mm, fill=1, stroke=0)
    canvas.setFillColor(MUTED)
    canvas.setFont("Nirmala", 8)
    canvas.drawString(16 * mm, 4.5 * mm, "Kalpana Traders")
    canvas.drawRightString(PAGE_W - 16 * mm, 4.5 * mm, str(doc.page))
    canvas.restoreState()


def build():
    doc = BaseDocTemplate(
        str(OUT),
        pagesize=A4,
        title="MSKP Technologies — Dealer Portal",
        author=COMPANY,
    )
    doc.addPageTemplates(
        [
            PageTemplate(id="cover", frames=[Frame(18 * mm, 26 * mm, PAGE_W - 36 * mm, PAGE_H - 52 * mm, id="c")], onPage=draw_cover),
            PageTemplate(id="body", frames=[Frame(16 * mm, 16 * mm, PAGE_W - 32 * mm, PAGE_H - 34 * mm, id="b")], onPage=draw_page),
        ]
    )
    story = []

    if LOGO.exists():
        story.append(Spacer(1, 4 * mm))
        story.append(Image(str(LOGO), width=52 * mm, height=52 * mm, hAlign="CENTER"))
    story.append(Spacer(1, 6 * mm))
    story.append(P("DEALER PORTAL", "kicker"))
    story.append(Spacer(1, 3 * mm))
    story.append(P("Apna order,<br/>apni price list,<br/>apni support.", "title"))
    story.append(Spacer(1, 6 * mm))
    story.append(
        P(
            "Kalpana Traders ke dealers ke liye.<br/>Office ko phone kiye bina quotation, payment<br/>aur warranty yahin se dekhiye.",
            "sub",
        )
    )
    story.append(NextPageTemplate("body"))
    story.append(PageBreak())

    story.append(P("Portal kis liye hai", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(
        P(
            "Dealer Portal aapka khud ka login hai. Isme Kalpana Traders ka staff software nahi khulta. Aap sirf apni company ka hisaab dekhte hain — doosre dealer ka rate, order ya complaint nahi."
        )
    )
    story.append(
        P(
            "Login woh email aur password se hota hai jo company aapke dealer account ke saath alag se bhejti hai. Yeh letter login ki jagah nahi hai."
        )
    )
    story.append(P("Char screen, bas", "h2"))
    story.append(
        table(
            ["Screen", "Aap yahan kya karte hain"],
            [
                ["Dashboard", "Apne orders ki sankhya, outstanding amount, khule support tickets aur warranty claims — ek nazar mein."],
                ["Products & Catalog", "Product code, naam aur MRP. Catalog PDF bhi yahin se khulti hai."],
                ["Orders & PI", "Apni quotation aur tax invoice: number, date, status, amount, kitna baaki hai, aur PDF."],
                ["Support & Warranty", "Complaint ticket, aur serial number par warranty claim."],
            ],
            [42 * mm, 128 * mm],
        )
    )

    story.append(Spacer(1, 3 * mm))
    story.append(P("Kaise shuru karein", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.extend(
        bullets(
            [
                "Home page par naya dealer register kar sakta hai. Account company approve karti hai.",
                "Approved dealer ko email milti hai. Usse Dealer Portal login kholta hai — staff login nahi.",
                "Sign in ke baad upar char tabs hain: Dashboard, Products & Catalog, Orders & PI, Support & Warranty.",
                "Kaam khatam hone par Sign out dabayein, khaas kar shared phone ya computer par.",
            ]
        )
    )

    story.append(P("Dashboard", "h2"))
    story.append(
        P(
            "Yeh pehla page aapka naam ya company naam dikhata hai. Chaar numbers hote hain: kitne orders / PI, kitna outstanding, kitne tickets khule hain, aur kitne warranty claims. Rate list yahan nahi hoti — woh Products par hai."
        )
    )

    story.append(PageBreak())
    story.append(P("Products aur catalog", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(
        P(
            "Yahan aapko wahi products dikhte hain jo aapke portal account se jude hain. Har line par product code, product naam aur MRP hota hai. Upar catalog ki PDF hoti hai — brochure ya price list — jo nayi tab mein khulti hai."
        )
    )
    story.append(
        P(
            "MRP screen par dikhta hai. Aapka dealer rate aur GST quotation alag se Orders mein PDF ke roop mein aati hai. Screen ka rate aur quotation ka rate alag ho to quotation ko maanen."
        )
    )

    story.append(P("Orders aur PI", "h2"))
    story.append(P("Is table mein sirf aapke documents aate hain."))
    story.append(
        table(
            ["Column", "Matlab"],
            [
                ["Number", "Tax invoice number, aur agar woh na ho to quotation / PI number."],
                ["Date", "Document ki date."],
                ["Status", "Abhi document kis stage par hai."],
                ["Amount", "Grand total."],
                ["Due", "Abhi kitna balance baaki hai."],
                ["PDF", "Wahi quotation ya invoice download. Office se file mangane ki zaroorat nahi."],
            ],
            [36 * mm, 134 * mm],
        )
    )

    story.append(Spacer(1, 3 * mm))
    story.append(P("Support aur warranty", "h1"))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceAfter=8))
    story.append(P("Do alag kaam hain. Dono isi page par hain."))
    story.extend(
        bullets(
            [
                "Support ticket: problem seedhe likh kar submit karein. Ticket aapki list mein aa jaata hai. Office usi record par jawab deta hai.",
                "Warranty claim: product ka serial number aur issue likhein. Serial system mein registered hona chahiye, tab claim jaata hai.",
                "Galat serial par claim nahi banta. Serial invoice ya product par wahi likhein jo diya gaya hai.",
                "Warranty tabhi cover karti hai jitni invoice ya warranty card par likhi ho. Physical damage, paani, overload ya unauthorized repair cover ke bahar hai.",
            ]
        )
    )

    story.append(P("Aapko kya nahi dikhega", "h2"))
    story.extend(
        bullets(
            [
                "Doosre dealer ka order, rate ya outstanding.",
                "Company ka staff attendance, salary ya purchase.",
                "Kisi aur customer ki quotation.",
            ]
        )
    )
    story.append(
        P(
            "Agar koi number galat lage, PDF download karke rakhein aur office ko wohi document number bata dein. Phone par poora hisaab dohraane ki zaroorat nahi."
        )
    )

    story.append(Spacer(1, 4 * mm))
    story.append(HRFlowable(width="100%", thickness=1, color=GOLD, spaceBefore=2, spaceAfter=6))
    story.append(P(COMPANY, "h2"))
    story.append(P("Kalpana Traders ke liye Dealer Portal."))
    story.append(P("Phone  9289975453    ·    hrbp@kalpanatraders.com    ·    www.kalpanatraders.com", "small"))

    doc.build(story)
    print(OUT)


if __name__ == "__main__":
    build()
