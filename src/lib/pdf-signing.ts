export type PlacementKind = "SIGNATURE" | "CHECKMARK" | "CROSSMARK" | "TEXT";

export interface PlacementItem {
  id: string;
  kind: PlacementKind;
  pageIndex: number;
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
  text?: string;
  colorHex?: string;
}

export interface PdfDrawRect {
  x: number;
  y: number;
  width: number;
  height: number;
  rotateDegrees: number;
}

export function getThaiDateText(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, "0");
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const beYear = now.getFullYear() + 543;
  return `${d}/${m}/${beYear}`;
}

export function clampRatio(value: number, min = 0, max = 1): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Converts a normalized top-left viewport rectangle (0..1) into pdf-lib bottom-left
 * coordinates while accounting for PDF page rotation (0, 90, 180, 270).
 */
export function mapViewportRectToPdfRect(params: {
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
  pageWidth: number;
  pageHeight: number;
  rotationAngle: number;
}): PdfDrawRect {
  const { xRatio, yRatio, widthRatio, heightRatio, pageWidth, pageHeight, rotationAngle } = params;
  const normRot = ((rotationAngle % 360) + 360) % 360;

  if (normRot === 90) {
    const viewW = pageHeight;
    const viewH = pageWidth;
    const vx = xRatio * viewW;
    const vy = yRatio * viewH;
    const vw = widthRatio * viewW;
    const vh = heightRatio * viewH;
    return {
      x: vy + vh,
      y: vx,
      width: vw,
      height: vh,
      rotateDegrees: 90,
    };
  }

  if (normRot === 180) {
    const vx = xRatio * pageWidth;
    const vy = yRatio * pageHeight;
    const vw = widthRatio * pageWidth;
    const vh = heightRatio * pageHeight;
    return {
      x: pageWidth - vx,
      y: vy + vh,
      width: vw,
      height: vh,
      rotateDegrees: 180,
    };
  }

  if (normRot === 270) {
    const viewW = pageHeight;
    const viewH = pageWidth;
    const vx = xRatio * viewW;
    const vy = yRatio * viewH;
    const vw = widthRatio * viewW;
    const vh = heightRatio * viewH;
    return {
      x: pageWidth - (vy + vh),
      y: pageHeight - vx,
      width: vw,
      height: vh,
      rotateDegrees: 270,
    };
  }

  const drawW = widthRatio * pageWidth;
  const drawH = heightRatio * pageHeight;
  const drawX = xRatio * pageWidth;
  const drawY = pageHeight - yRatio * pageHeight - drawH;

  return {
    x: drawX,
    y: drawY,
    width: drawW,
    height: drawH,
    rotateDegrees: 0,
  };
}
