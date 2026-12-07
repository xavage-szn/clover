import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ContractModel } from "@/lib/contract-doc";

const GREEN = rgb(0.016, 0.471, 0.341);
const INK = rgb(0.1, 0.1, 0.1);
const GREY = rgb(0.4, 0.4, 0.4);
const LIGHT = rgb(0.85, 0.85, 0.85);

/** The standard PDF fonts only know basic Latin, so other characters are simplified. */
function clean(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/₦/g, "NGN ")
    .replace(/[^\x20-\x7e]/g, "?");
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of clean(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** The round Clover seal, drawn with vector shapes. */
function drawStamp(page: PDFPage, cx: number, cy: number, radius: number, font: PDFFont, label: string) {
  page.drawCircle({ x: cx, y: cy, size: radius, borderColor: GREEN, borderWidth: 2, opacity: 0, borderOpacity: 0.85 });
  page.drawCircle({ x: cx, y: cy, size: radius * 0.85, borderColor: GREEN, borderWidth: 0.7, opacity: 0, borderOpacity: 0.85 });
  for (let tick = 0; tick < 36; tick += 1) {
    const angle = (tick / 36) * Math.PI * 2;
    page.drawLine({
      start: { x: cx + Math.cos(angle) * radius * 0.89, y: cy + Math.sin(angle) * radius * 0.89 },
      end: { x: cx + Math.cos(angle) * radius * 0.96, y: cy + Math.sin(angle) * radius * 0.96 },
      thickness: 0.7,
      color: GREEN,
      opacity: 0.85,
    });
  }
  // the sprout
  const s = radius / 46;
  const leaf = (path: string) =>
    page.drawSvgPath(path, { x: cx - 50 * s, y: cy + 50 * s, scale: s, color: GREEN, opacity: 0.85 });
  leaf("M50 49 C44 44 36 44 34 36 C42 35 49 39 50 49 Z");
  leaf("M50 49 C54 42 61 40 66 33 C66 41 61 48 50 49 Z");
  leaf("M48.6 48 L51.4 48 L50.6 58 L49.4 58 Z");
  const name = "CLOVER";
  page.drawText(name, { x: cx - font.widthOfTextAtSize(name, radius * 0.24) / 2, y: cy - radius * 0.42, size: radius * 0.24, font, color: GREEN, opacity: 0.85 });
  page.drawText(label, { x: cx - font.widthOfTextAtSize(label, radius * 0.14) / 2, y: cy - radius * 0.62, size: radius * 0.14, font, color: GREEN, opacity: 0.85 });
}

export async function buildContractPdf(model: ContractModel): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${model.title} ${model.ref}`);
  pdf.setAuthor("Clover");
  pdf.setSubject(model.kindLabel);

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const script = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const mono = await pdf.embedFont(StandardFonts.Courier);
  const logo = await pdf.embedPng(await readFile(path.join(process.cwd(), "public", "clover.png")));

  const W = 595;
  const H = 842;
  const M = 48;
  const inner = W - M * 2;
  let page = pdf.addPage([W, H]);
  let y = H - M;

  const ensure = (needed: number) => {
    if (y - needed < M + 14) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };
  const footer = (target: PDFPage, number: number, total: number) => {
    const text = clean(`Issued by Clover on its test platform. Reference ${model.ref}. Page ${number} of ${total}`);
    target.drawText(text, { x: W / 2 - regular.widthOfTextAtSize(text, 7.5) / 2, y: 28, size: 7.5, font: regular, color: GREY });
  };

  // Header: logo left, kind and reference right
  const logoHeight = 34;
  const logoWidth = (logo.width / logo.height) * logoHeight;
  page.drawImage(logo, { x: M, y: y - logoHeight, width: logoWidth, height: logoHeight });
  const kind = clean(model.kindLabel.toUpperCase());
  page.drawText(kind, { x: W - M - bold.widthOfTextAtSize(kind, 8.5), y: y - 12, size: 8.5, font: bold, color: GREEN });
  const ref = clean(model.ref);
  page.drawText(ref, { x: W - M - mono.widthOfTextAtSize(ref, 9), y: y - 27, size: 9, font: mono, color: GREY });
  y -= logoHeight + 10;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.6, color: GREEN });
  y -= 28;

  // Title and introduction
  const title = clean(model.title.toUpperCase());
  page.drawText(title, { x: W / 2 - bold.widthOfTextAtSize(title, 17) / 2, y, size: 17, font: bold, color: INK });
  y -= 22;
  for (const line of wrap(model.intro, regular, 10, inner - 40)) {
    page.drawText(line, { x: W / 2 - regular.widthOfTextAtSize(line, 10) / 2, y, size: 10, font: regular, color: GREY });
    y -= 14;
  }
  y -= 6;

  // Parties
  const boxW = (inner - 14) / 2;
  const boxH = 56;
  [model.partyA, model.partyB].forEach((party, index) => {
    const x = M + index * (boxW + 14);
    page.drawRectangle({ x, y: y - boxH, width: boxW, height: boxH, borderColor: LIGHT, borderWidth: 1 });
    page.drawText(clean(party.role.toUpperCase()), { x: x + 10, y: y - 16, size: 7.5, font: bold, color: GREEN });
    page.drawText(clean(party.name).slice(0, 38), { x: x + 10, y: y - 32, size: 12, font: bold, color: INK });
    wrap(party.detail, regular, 8.5, boxW - 20)
      .slice(0, 2)
      .forEach((line, row) => page.drawText(line, { x: x + 10, y: y - 45 - row * 11, size: 8.5, font: regular, color: GREY }));
  });
  y -= boxH + 18;

  // Terms
  page.drawText("TERMS OF THE DEAL", { x: M, y, size: 8, font: bold, color: GREY });
  y -= 8;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.7, color: LIGHT });
  for (const term of model.terms) {
    const lines = wrap(term.value, bold, 9.5, inner - 140);
    ensure(lines.length * 12 + 12);
    y -= 13;
    page.drawText(clean(term.label), { x: M, y, size: 8.5, font: bold, color: GREY });
    lines.forEach((line, row) => page.drawText(line, { x: M + 140, y: y - row * 12, size: 9.5, font: bold, color: INK }));
    y -= (lines.length - 1) * 12 + 5;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: LIGHT });
  }
  y -= 16;

  // Conditions
  ensure(40);
  page.drawText("CONDITIONS", { x: M, y, size: 8, font: bold, color: GREY });
  y -= 14;
  for (const clause of model.clauses) {
    const lines = wrap(clause.text, regular, 8.5, inner);
    ensure(lines.length * 10.5 + 24);
    page.drawText(clean(clause.heading), { x: M, y, size: 9.5, font: bold, color: INK });
    y -= 13;
    for (const line of lines) {
      page.drawText(line, { x: M, y, size: 8.5, font: regular, color: GREY });
      y -= 10.5;
    }
    y -= 4;
  }

  // Signatures, each with a Clover stamp
  ensure(118);
  y -= 8;
  const sigW = (inner - 40) / 2;
  model.signatories.forEach((signatory, index) => {
    const x = M + index * (sigW + 40);
    const name = clean(signatory.name);
    const size = Math.min(24, (sigW - 20) / Math.max(1, name.length * 0.42));
    page.drawText(name, { x, y: y - 46, size, font: script, color: rgb(0.1, 0.12, 0.2) });
    drawStamp(page, x + sigW - 34, y - 30, 31, bold, "VERIFIED");
    page.drawLine({ start: { x, y: y - 56 }, end: { x: x + sigW, y: y - 56 }, thickness: 0.8, color: rgb(0.55, 0.55, 0.55) });
    page.drawText(name, { x, y: y - 69, size: 9, font: bold, color: INK });
    wrap(signatory.role, regular, 8, sigW)
      .slice(0, 2)
      .forEach((line, row) => page.drawText(line, { x, y: y - 80 - row * 10, size: 8, font: regular, color: GREY }));
    page.drawText(clean(`Signed ${model.dateText}`), { x, y: y - 101, size: 7.5, font: regular, color: GREY });
  });

  const pages = pdf.getPages();
  pages.forEach((target, index) => footer(target, index + 1, pages.length));
  return pdf.save();
}
