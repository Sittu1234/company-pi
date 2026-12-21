export type DealerPriceColumn = {
  key: "model" | "battery" | "price" | "gst" | "fullPrice";
  label: string;
  width: number;
};

export type DealerPricePdfRow = {
  model: string;
  battery: string;
  price: string;
  gst: string;
  fullPrice: string;
};

export type DealerPricePdfInput = {
  title: string;
  date: string;
  dealerName: string;
  validUntil: string;
  note: string;
  columns: DealerPriceColumn[];
  rows: DealerPricePdfRow[];
  companyName: string;
  companyLines: string[];
};

const PAGE_W = 595;
const PAGE_H = 842;
const LEFT = 40;
const RIGHT = 555;

function pdfText(value: string) {
  return value
    .replace(/₹/g, "Rs. ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdf(value: string) {
  return pdfText(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function money(value: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return pdfText(value);
  return `Rs. ${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function wrap(text: string, width: number) {
  const words = pdfText(text).split(" ").filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  const limit = Math.max(8, Math.floor(width / 5.2));
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= limit) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function cellValue(row: DealerPricePdfRow, key: DealerPriceColumn["key"]) {
  if (key === "price" || key === "fullPrice") return money(row[key]);
  if (key === "gst") return row.gst ? `${pdfText(row.gst)}%` : "";
  return row[key];
}

export function buildDealerPricePdf(input: DealerPricePdfInput) {
  const pages: string[][] = [[]];
  let page = pages[0];
  let y = 800;

  const add = (command: string) => page.push(command);
  const text = (value: string, x: number, size: number, bold = false) => {
    add(`BT /${bold ? "F2" : "F1"} ${size} Tf ${x} ${y} Td (${escapePdf(value)}) Tj ET`);
  };
  const line = (yPos: number) => {
    add(`0.75 w 0.09 0.20 0.31 RG ${LEFT} ${yPos} m ${RIGHT} ${yPos} l S`);
  };
  const newPage = () => {
    pages.push([]);
    page = pages[pages.length - 1];
    y = 800;
  };

  text(input.companyName || "Kalpana Traders", LEFT, 16, true);
  y -= 18;
  text("Universal Dealer Price List", LEFT, 11, true);
  y -= 16;
  for (const companyLine of input.companyLines) {
    if (!companyLine.trim()) continue;
    text(companyLine, LEFT, 9);
    y -= 12;
  }
  y -= 4;
  line(y);
  y -= 20;
  text(input.title, LEFT, 13, true);
  y -= 16;
  text(`Date: ${input.date || "-"}`, LEFT, 10);
  y -= 14;
  if (input.dealerName.trim()) {
    text(`Prepared for: ${input.dealerName}`, LEFT, 10);
    y -= 14;
  }
  if (input.validUntil.trim()) {
    text(`Valid until: ${input.validUntil}`, LEFT, 10);
    y -= 14;
  }
  y -= 6;

  const drawHeader = () => {
    add(`0.09 0.20 0.31 rg ${LEFT} ${y - 6} ${RIGHT - LEFT} 20 re f`);
    let x = LEFT + 6;
    const headerY = y;
    y = headerY;
    for (const column of input.columns) {
      add(`BT /F2 9 Tf 1 1 1 rg ${x} ${y} Td (${escapePdf(column.label)}) Tj ET`);
      x += column.width;
    }
    add("0 0 0 rg");
    y -= 22;
  };

  drawHeader();

  input.rows.forEach((row, index) => {
    const wrapped = input.columns.map((column) => wrap(cellValue(row, column.key), column.width - 10));
    const height = Math.max(...wrapped.map((lines) => lines.length)) * 12 + 8;
    if (y - height < 50) {
      newPage();
      drawHeader();
    }
    if (index % 2 === 0) add(`0.95 0.97 0.99 rg ${LEFT} ${y - height + 12} ${RIGHT - LEFT} ${height} re f`);
    add("0 0 0 rg");
    let x = LEFT + 6;
    input.columns.forEach((column, columnIndex) => {
      wrapped[columnIndex].forEach((part, lineIndex) => {
        add(`BT /F1 9 Tf ${x} ${y - lineIndex * 12} Td (${escapePdf(part)}) Tj ET`);
      });
      x += column.width;
    });
    y -= height;
  });

  if (input.note.trim()) {
    y -= 16;
    if (y < 70) newPage();
    text("Note", LEFT, 10, true);
    y -= 14;
    for (const part of wrap(input.note, RIGHT - LEFT)) {
      if (y < 50) newPage();
      text(part, LEFT, 9);
      y -= 12;
    }
  }

  const objects: string[] = [];
  const offsets: number[] = [];
  const addObject = (body: string) => {
    objects.push(body);
  };

  addObject("<< /Type /Catalog /Pages 2 0 R >>");
  const pageIds = pages.map((_, index) => 3 + index * 2);
  addObject(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`);

  pages.forEach((commands, index) => {
    const contentId = pageIds[index] + 1;
    const footer = `BT /F1 8 Tf 40 28 Td (${escapePdf(`Kalpana Traders  |  Page ${index + 1} of ${pages.length}`)}) Tj ET`;
    const stream = [...commands, footer].join("\n");
    addObject(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${3 + pages.length * 2} 0 R /F2 ${4 + pages.length * 2} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    addObject(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });

  addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

  let pdf = "%PDF-1.4\n";
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
