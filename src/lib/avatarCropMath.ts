export const MIN_AVATAR_ZOOM = 1;
export const MAX_AVATAR_ZOOM = 3;
export const AVATAR_EXPORT_SIZE = 512;
export const MAX_RAW_AVATAR_SELECT_BYTES = 10 * 1024 * 1024; // 10 MB

export function computeBaseCoverScale(
  imgWidth: number,
  imgHeight: number,
  viewportSize: number
): number {
  const minDim = Math.min(imgWidth, imgHeight);
  if (minDim <= 0 || viewportSize <= 0) {
    return 1;
  }
  return viewportSize / minDim;
}

export function normalizeRotationDeg(deg: number): number {
  let normalized = ((deg + 180) % 360 + 360) % 360 - 180;
  if (normalized === -180) {
    normalized = 180;
  }
  return Object.is(normalized, -0) ? 0 : normalized;
}

export function clampCropOffset(params: {
  offsetX: number;
  offsetY: number;
  imgWidth: number;
  imgHeight: number;
  viewportSize: number;
  zoom: number;
  rotationDeg: number;
}): { offsetX: number; offsetY: number } {
  const {
    offsetX,
    offsetY,
    imgWidth,
    imgHeight,
    viewportSize,
    zoom,
    rotationDeg,
  } = params;

  const safeZoom = Math.min(MAX_AVATAR_ZOOM, Math.max(MIN_AVATAR_ZOOM, zoom));
  const scale = computeBaseCoverScale(imgWidth, imgHeight, viewportSize) * safeZoom;
  const radius = viewportSize / 2;

  const maxLocalX = Math.max(0, (imgWidth * scale) / 2 - radius);
  const maxLocalY = Math.max(0, (imgHeight * scale) / 2 - radius);

  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // Project viewport offset onto image's rotated local axes
  const pu = offsetX * cos + offsetY * sin;
  const pv = -offsetX * sin + offsetY * cos;

  const clampedU = Math.min(maxLocalX, Math.max(-maxLocalX, pu));
  const clampedV = Math.min(maxLocalY, Math.max(-maxLocalY, pv));

  // Reconstruct viewport offset from clamped local axes
  const clampedX = clampedU * cos - clampedV * sin;
  const clampedY = clampedU * sin + clampedV * cos;

  return {
    offsetX: Object.is(clampedX, -0) ? 0 : clampedX,
    offsetY: Object.is(clampedY, -0) ? 0 : clampedY,
  };
}

export function scaleOffsetForViewport(
  offset: { offsetX: number; offsetY: number },
  fromSize: number,
  toSize: number
): { offsetX: number; offsetY: number } {
  if (fromSize <= 0 || toSize <= 0) {
    return { offsetX: 0, offsetY: 0 };
  }
  const ratio = toSize / fromSize;
  return {
    offsetX: offset.offsetX * ratio,
    offsetY: offset.offsetY * ratio,
  };
}
