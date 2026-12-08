import { PDFDocument, PDFFont, degrees, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import fs from "node:fs/promises";
import path from "node:path";
import { clampRatio, mapViewportRectToPdfRect, PlacementItem } from "@/lib/pdf-signing";

let cachedThaiFontBytes: Uint8Array | null = null;

async function getThaiFontBytes(): Promise<Uint8Array | null> {
  if (cachedThaiFontBytes) {
    return cachedThaiFontBytes;
  }
  try {
    const fontPath = path.join(process.cwd(), "public", "fonts", "Sarabun-Regular.ttf");
    const buffer = await fs.readFile(fontPath);
    cachedThaiFontBytes = new Uint8Array(buffer);
    return cachedThaiFontBytes;
  } catch (err) {
    console.warn("Could not load Thai font Sarabun-Regular.ttf:", err);
    return null;
  }
}

function parseRgbColor(hex?: string) {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) {
    return rgb(0.06, 0.14, 0.36);
  }
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return rgb(r, g, b);
}

/**
 * Wraps Thai/English text to fit inside a given maxWidth using pdf-lib font measurements.
 */
function wrapTextLines(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push("");
      continue;
    }

    // Check if whole paragraph fits on 1 line
    if (font.widthOfTextAtSize(para, fontSize) <= maxWidth) {
      lines.push(para);
      continue;
    }

    // Split by spaces first; if Thai without spaces overflows, wrap by character chunks
    const tokens = para.split(/(\s+)/);
    let currentLine = "";

    for (const token of tokens) {
      const candidate = currentLine + token;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        currentLine = candidate;
      } else if (!currentLine) {
        // Single long token (e.g. continuous Thai sentence): break cleanly by characters
        let chunk = "";
        for (const ch of Array.from(token)) {
          const nextChunk = chunk + ch;
          if (font.widthOfTextAtSize(nextChunk, fontSize) <= maxWidth || !chunk) {
            chunk = nextChunk;
          } else {
            lines.push(chunk);
            chunk = ch;
          }
        }
        currentLine = chunk;
      } else {
        lines.push(currentLine.trimEnd());
        currentLine = token.trimStart();
      }
    }
    if (currentLine) {
      lines.push(currentLine.trimEnd());
    }
  }

  return lines.length > 0 ? lines : [text];
}

export async function applyPlacementsToPdfBuffer(params: {
  pdfBytes: Uint8Array;
  signatureBytes?: Uint8Array | null;
  placements: PlacementItem[];
}): Promise<Uint8Array> {
  const { pdfBytes, signatureBytes, placements } = params;

  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  if (pages.length === 0) {
    throw new Error("เอกสาร PDF ไม่มีหน้ากระดาษที่สามารถลงนามได้");
  }

  const embeddedSignature = signatureBytes ? await pdfDoc.embedPng(signatureBytes) : null;

  const safePlacements = placements.filter(
    (p): p is PlacementItem => Boolean(p) && typeof p === "object" && !Array.isArray(p)
  );
  const needsText = safePlacements.some(
    (p) => p.kind === "TEXT" && typeof p.text === "string" && p.text.trim().length > 0
  );
  let thaiFont: PDFFont | null = null;
  if (needsText) {
    const fontBytes = await getThaiFontBytes();
    if (!fontBytes) {
      throw new Error("ไม่พบไฟล์ฟอนต์ Sarabun-Regular.ttf สำหรับพิมพ์ข้อความภาษาไทย");
    }
    pdfDoc.registerFontkit(fontkit);
    thaiFont = await pdfDoc.embedFont(fontBytes, { subset: false });
  }

  for (const item of safePlacements) {
    if (!Number.isInteger(item.pageIndex) || item.pageIndex < 0 || item.pageIndex >= pages.length) {
      continue;
    }

    const page = pages[item.pageIndex];
    const { width: pageWidth, height: pageHeight } = page.getSize();
    const rotationAngle = page.getRotation().angle;

    const xRatio = clampRatio(item.xRatio, 0, 0.98);
    const yRatio = clampRatio(item.yRatio, 0, 0.98);
    const widthRatio = clampRatio(item.widthRatio, 0.01, 1 - xRatio);
    const heightRatio = clampRatio(item.heightRatio, 0.01, 1 - yRatio);

    const rect = mapViewportRectToPdfRect({
      xRatio,
      yRatio,
      widthRatio,
      heightRatio,
      pageWidth,
      pageHeight,
      rotationAngle,
    });

    const color = parseRgbColor(item.colorHex);
    const rad = (rect.rotateDegrees * Math.PI) / 180;
    const toPdfPt = (lx: number, ly: number) => ({
      x: rect.x + lx * Math.cos(rad) - ly * Math.sin(rad),
      y: rect.y + lx * Math.sin(rad) + ly * Math.cos(rad),
    });

    if (item.kind === "SIGNATURE" && embeddedSignature) {
      const imgScale = Math.min(
        rect.width / embeddedSignature.width,
        rect.height / embeddedSignature.height
      );
      const fittedW = embeddedSignature.width * imgScale;
      const fittedH = embeddedSignature.height * imgScale;
      const offsetX = (rect.width - fittedW) / 2;
      const offsetY = (rect.height - fittedH) / 2;
      const origin = toPdfPt(offsetX, offsetY);

      page.drawImage(embeddedSignature, {
        x: origin.x,
        y: origin.y,
        width: fittedW,
        height: fittedH,
        rotate: degrees(rect.rotateDegrees),
      });
    } else if (item.kind === "CHECKMARK") {
      const pad = Math.min(rect.width, rect.height) * 0.18;
      const thickness = Math.max(1.5, Math.min(rect.width, rect.height) * 0.13);
      const a = toPdfPt(pad, rect.height * 0.45);
      const b = toPdfPt(rect.width * 0.4, pad);
      const c = toPdfPt(rect.width - pad, rect.height - pad);

      page.drawLine({ start: a, end: b, thickness, color });
      page.drawLine({ start: b, end: c, thickness, color });
    } else if (item.kind === "CROSSMARK") {
      const pad = Math.min(rect.width, rect.height) * 0.2;
      const thickness = Math.max(1.5, Math.min(rect.width, rect.height) * 0.13);
      const tl = toPdfPt(pad, rect.height - pad);
      const br = toPdfPt(rect.width - pad, pad);
      const tr = toPdfPt(rect.width - pad, rect.height - pad);
      const bl = toPdfPt(pad, pad);

      page.drawLine({ start: tl, end: br, thickness, color });
      page.drawLine({ start: tr, end: bl, thickness, color });
    } else if (item.kind === "TEXT" && thaiFont && typeof item.text === "string" && item.text.trim()) {
      const rawText = item.text.trim().slice(0, 1000);
      const isTallBox = rect.height >= 26 || rawText.includes("\n");

      if (!isTallBox) {
        let fontSize = Math.max(8, Math.min(18, rect.height * 0.6));
        const textWidth = thaiFont.widthOfTextAtSize(rawText, fontSize);
        if (textWidth > rect.width && textWidth > 0) {
          fontSize = Math.max(6.5, fontSize * (rect.width / textWidth));
        }
        const finalWidth = thaiFont.widthOfTextAtSize(rawText, fontSize);
        const offsetX = Math.max(0, (rect.width - finalWidth) / 2);
        const offsetY = Math.max(2, (rect.height - fontSize * 0.72) / 2);
        const pt = toPdfPt(offsetX, offsetY);

        page.drawText(rawText, {
          x: pt.x,
          y: pt.y,
          size: fontSize,
          font: thaiFont,
          color,
          rotate: degrees(rect.rotateDegrees),
        });
      } else {
        // Multi-line wrapped comment box
        let fontSize = Math.max(9, Math.min(14, rect.height * 0.24));
        let lines = wrapTextLines(rawText, thaiFont, fontSize, Math.max(20, rect.width - 6));
        const lineHeight = fontSize * 1.3;
        while (lines.length * lineHeight > rect.height && fontSize > 7.5) {
          fontSize -= 0.75;
          lines = wrapTextLines(rawText, thaiFont, fontSize, Math.max(20, rect.width - 6));
        }
        const stepY = fontSize * 1.28;
        const startY = rect.height - fontSize - 2;

        lines.forEach((line, idx) => {
          const ly = startY - idx * stepY;
          if (ly < 0) return;
          const pt = toPdfPt(3, ly);
          page.drawText(line, {
            x: pt.x,
            y: pt.y,
            size: fontSize,
            font: thaiFont!,
            color,
            rotate: degrees(rect.rotateDegrees),
          });
        });
      }
    }
  }

  return await pdfDoc.save();
}
