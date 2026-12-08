"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Check,
  FlipHorizontal2,
  Loader2,
  Move,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  AVATAR_EXPORT_SIZE,
  MAX_AVATAR_ZOOM,
  MIN_AVATAR_ZOOM,
  clampCropOffset,
  computeBaseCoverScale,
  normalizeRotationDeg,
  scaleOffsetForViewport,
} from "@/lib/avatarCropMath";

export interface AvatarCropperModalProps {
  open: boolean;
  file: File | null;
  uploading?: boolean;
  onCancel: () => void;
  onPickAnother?: () => void;
  onConfirm: (croppedBlob: Blob, fileName: string) => void | Promise<void>;
}

const VIEWPORT_SIZE = 280;
const MINI_PREVIEW_SIZE = 44;

function drawTransformedAvatar(params: {
  ctx: CanvasRenderingContext2D;
  img: HTMLImageElement;
  size: number;
  offsetX: number;
  offsetY: number;
  zoom: number;
  rotationDeg: number;
  flipHorizontal: boolean;
  backdropColor?: string;
}) {
  const {
    ctx,
    img,
    size,
    offsetX,
    offsetY,
    zoom,
    rotationDeg,
    flipHorizontal,
    backdropColor,
  } = params;

  ctx.clearRect(0, 0, size, size);
  if (backdropColor) {
    ctx.fillStyle = backdropColor;
    ctx.fillRect(0, 0, size, size);
  }

  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  const scale = computeBaseCoverScale(imgW, imgH, size) * zoom;
  const center = size / 2;

  ctx.save();
  ctx.translate(center + offsetX, center + offsetY);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.scale(flipHorizontal ? -scale : scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, -imgW / 2, -imgH / 2, imgW, imgH);
  ctx.restore();
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

export function AvatarCropperModal({
  open,
  file,
  uploading = false,
  onCancel,
  onPickAnother,
  onConfirm,
}: AvatarCropperModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniPreviewRef = useRef<HTMLCanvasElement | null>(null);

  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [loadingImage, setLoadingImage] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const [zoom, setZoom] = useState(1);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [flipHorizontal, setFlipHorizontal] = useState(false);
  const [offset, setOffset] = useState({ offsetX: 0, offsetY: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const dragStateRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    origOffsetX: 0,
    origOffsetY: 0,
  });

  const latestTransformRef = useRef({
    zoom,
    rotationDeg,
    offset,
    loadedImage,
  });
  latestTransformRef.current = { zoom, rotationDeg, offset, loadedImage };

  const isBusy = uploading || isExporting;

  // Load chosen File into HTMLImageElement and clean up object URL properly
  useEffect(() => {
    if (!open || !file) {
      setLoadedImage(null);
      setDecodeError(null);
      setExportError(null);
      setLoadingImage(false);
      return;
    }

    let cancelled = false;
    const objectUrl = URL.createObjectURL(file);
    setLoadingImage(true);
    setDecodeError(null);
    setExportError(null);
    setZoom(1);
    setRotationDeg(0);
    setFlipHorizontal(false);
    setOffset({ offsetX: 0, offsetY: 0 });

    const img = new window.Image();
    img.onload = () => {
      if (cancelled) return;
      if ((img.naturalWidth || 0) <= 0 || (img.naturalHeight || 0) <= 0) {
        setDecodeError("ไม่สามารถอ่านขนาดของไฟล์รูปภาพนี้ได้");
        setLoadedImage(null);
      } else {
        setLoadedImage(img);
      }
      setLoadingImage(false);
    };
    img.onerror = () => {
      if (cancelled) return;
      setDecodeError("ไม่สามารถเปิดอ่านไฟล์รูปภาพนี้ได้ กรุณาเลือกไฟล์ PNG, JPG หรือ WEBP");
      setLoadedImage(null);
      setLoadingImage(false);
    };
    img.src = objectUrl;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [open, file]);

  // Body scroll lock & Escape handler
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isBusy) {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, isBusy, onCancel]);

  const applyTransformUpdate = useCallback(
    (next: { zoom?: number; rotationDeg?: number; offsetX?: number; offsetY?: number }) => {
      const img = latestTransformRef.current.loadedImage;
      const nextZoom = Math.min(
        MAX_AVATAR_ZOOM,
        Math.max(MIN_AVATAR_ZOOM, next.zoom ?? latestTransformRef.current.zoom)
      );
      const nextRot = normalizeRotationDeg(
        next.rotationDeg ?? latestTransformRef.current.rotationDeg
      );
      const rawX = next.offsetX ?? latestTransformRef.current.offset.offsetX;
      const rawY = next.offsetY ?? latestTransformRef.current.offset.offsetY;

      setZoom(nextZoom);
      setRotationDeg(nextRot);

      if (img) {
        const clamped = clampCropOffset({
          offsetX: rawX,
          offsetY: rawY,
          imgWidth: img.naturalWidth || img.width,
          imgHeight: img.naturalHeight || img.height,
          viewportSize: VIEWPORT_SIZE,
          zoom: nextZoom,
          rotationDeg: nextRot,
        });
        setOffset(clamped);
      } else {
        setOffset({ offsetX: rawX, offsetY: rawY });
      }
    },
    []
  );

  // Non-passive mouse wheel zoom on main canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!open || !canvas) return;

    const handleWheel = (e: WheelEvent) => {
      if (!latestTransformRef.current.loadedImage || isBusy) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      const nextZoom =
        Math.round(
          Math.min(
            MAX_AVATAR_ZOOM,
            Math.max(MIN_AVATAR_ZOOM, latestTransformRef.current.zoom + delta)
          ) * 100
        ) / 100;
      applyTransformUpdate({ zoom: nextZoom });
    };

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", handleWheel);
    };
  }, [open, isBusy, applyTransformUpdate, loadedImage]);

  // Redraw main viewport canvas + circular mini preview whenever state changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImage) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backing = VIEWPORT_SIZE * dpr;
    if (canvas.width !== backing || canvas.height !== backing) {
      canvas.width = backing;
      canvas.height = backing;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    drawTransformedAvatar({
      ctx,
      img: loadedImage,
      size: VIEWPORT_SIZE,
      offsetX: offset.offsetX,
      offsetY: offset.offsetY,
      zoom,
      rotationDeg,
      flipHorizontal,
      backdropColor: "#0f172a",
    });

    // Subtle 3x3 alignment grid inside crop area while dragging
    if (isDragging) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(
        VIEWPORT_SIZE / 2,
        VIEWPORT_SIZE / 2,
        VIEWPORT_SIZE / 2,
        0,
        Math.PI * 2
      );
      ctx.clip();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = 1;
      const step = VIEWPORT_SIZE / 3;
      for (let i = 1; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(step * i, 0);
        ctx.lineTo(step * i, VIEWPORT_SIZE);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, step * i);
        ctx.lineTo(VIEWPORT_SIZE, step * i);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Dimmed corners outside circular crop boundary
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEWPORT_SIZE, VIEWPORT_SIZE);
    ctx.arc(
      VIEWPORT_SIZE / 2,
      VIEWPORT_SIZE / 2,
      VIEWPORT_SIZE / 2 - 1,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "rgba(15, 23, 42, 0.56)";
    ctx.fill("evenodd");

    ctx.beginPath();
    ctx.arc(
      VIEWPORT_SIZE / 2,
      VIEWPORT_SIZE / 2,
      VIEWPORT_SIZE / 2 - 1.5,
      0,
      Math.PI * 2
    );
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Update circular mini preview
    const mini = miniPreviewRef.current;
    if (mini) {
      const miniBacking = MINI_PREVIEW_SIZE * dpr;
      if (mini.width !== miniBacking || mini.height !== miniBacking) {
        mini.width = miniBacking;
        mini.height = miniBacking;
      }
      const mCtx = mini.getContext("2d");
      if (mCtx) {
        mCtx.save();
        mCtx.scale(dpr, dpr);
        const miniOffset = scaleOffsetForViewport(
          offset,
          VIEWPORT_SIZE,
          MINI_PREVIEW_SIZE
        );
        drawTransformedAvatar({
          ctx: mCtx,
          img: loadedImage,
          size: MINI_PREVIEW_SIZE,
          offsetX: miniOffset.offsetX,
          offsetY: miniOffset.offsetY,
          zoom,
          rotationDeg,
          flipHorizontal,
          backdropColor: "#ffffff",
        });
        mCtx.restore();
      }
    }
  }, [loadedImage, zoom, rotationDeg, flipHorizontal, offset, isDragging]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!loadedImage || isBusy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: offset.offsetX,
      origOffsetY: offset.offsetY,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (
      !isDragging ||
      dragStateRef.current.pointerId !== e.pointerId ||
      !loadedImage
    ) {
      return;
    }
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    applyTransformUpdate({
      offsetX: dragStateRef.current.origOffsetX + dx,
      offsetY: dragStateRef.current.origOffsetY + dy,
    });
  };

  const finishDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStateRef.current.pointerId = null;
    setIsDragging(false);
  };

  const handleReset = () => {
    setZoom(1);
    setRotationDeg(0);
    setFlipHorizontal(false);
    setOffset({ offsetX: 0, offsetY: 0 });
  };

  const handleExportAndConfirm = async () => {
    if (!loadedImage || isBusy) return;
    setExportError(null);
    setIsExporting(true);

    try {
      const exportCanvas = document.createElement("canvas");
      exportCanvas.width = AVATAR_EXPORT_SIZE;
      exportCanvas.height = AVATAR_EXPORT_SIZE;
      const ctx = exportCanvas.getContext("2d");
      if (!ctx) {
        setExportError("เบราว์เซอร์ไม่รองรับการครอบตัดรูปภาพ");
        return;
      }

      const exportOffset = scaleOffsetForViewport(
        offset,
        VIEWPORT_SIZE,
        AVATAR_EXPORT_SIZE
      );

      drawTransformedAvatar({
        ctx,
        img: loadedImage,
        size: AVATAR_EXPORT_SIZE,
        offsetX: exportOffset.offsetX,
        offsetY: exportOffset.offsetY,
        zoom,
        rotationDeg,
        flipHorizontal,
      });

      const webpBlob = await canvasToBlob(exportCanvas, "image/webp", 0.92);
      if (webpBlob && webpBlob.type === "image/webp") {
        await onConfirm(webpBlob, "avatar.webp");
        return;
      }

      // Fallback to JPEG with opaque white backdrop for browsers without WebP encoding
      drawTransformedAvatar({
        ctx,
        img: loadedImage,
        size: AVATAR_EXPORT_SIZE,
        offsetX: exportOffset.offsetX,
        offsetY: exportOffset.offsetY,
        zoom,
        rotationDeg,
        flipHorizontal,
        backdropColor: "#ffffff",
      });
      const jpegBlob = await canvasToBlob(exportCanvas, "image/jpeg", 0.92);
      if (!jpegBlob) {
        setExportError("ไม่สามารถสร้างไฟล์รูปโปรไฟล์ได้ กรุณาลองใหม่อีกครั้ง");
        return;
      }
      await onConfirm(jpegBlob, "avatar.jpg");
    } catch {
      setExportError("เกิดข้อผิดพลาดระหว่างประมวลผลรูปภาพ");
    } finally {
      setIsExporting(false);
    }
  };

  if (!open || !file || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={() => !isBusy && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-cropper-title"
        className="bg-surface border border-hairline w-full max-w-lg max-h-[92vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3
              id="avatar-cropper-title"
              className="text-base font-black text-ink"
            >
              ปรับแต่งและครอบตัดรูปโปรไฟล์
            </h3>
            <p className="text-[11px] text-ink-muted mt-0.5">
              ลากเพื่อจัดตำแหน่ง เลื่อนลูกกลิ้งเมาส์หรือแถบเพื่อซูม และหมุนปรับองศาได้
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            aria-label="ปิดหน้าต่าง"
            className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-surface-tonal disabled:opacity-40 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {(decodeError || exportError) && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{decodeError || exportError}</span>
            </div>
          )}

          {/* Crop Stage + Mini Preview */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative rounded-3xl overflow-hidden border border-hairline bg-slate-900 shadow-inner w-[280px] h-[280px] flex items-center justify-center">
              {loadingImage && (
                <div className="flex flex-col items-center gap-2 text-xs text-slate-300">
                  <Loader2 className="w-6 h-6 animate-spin" />
                  <span>กำลังโหลดรูปภาพ...</span>
                </div>
              )}

              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={finishDrag}
                className={`w-[280px] h-[280px] touch-none select-none ${
                  loadedImage && !isBusy
                    ? isDragging
                      ? "cursor-grabbing"
                      : "cursor-grab"
                    : "pointer-events-none opacity-0"
                }`}
              />

              {loadedImage && !loadingImage && (
                <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-slate-900/75 text-[10px] font-medium text-white/90 inline-flex items-center gap-1 whitespace-nowrap">
                  <Move className="w-3 h-3" />
                  <span>ลากเพื่อจัดตำแหน่งภาพ</span>
                </div>
              )}
            </div>

            {loadedImage && (
              <div className="flex items-center gap-2.5 text-[11px] text-ink-secondary">
                <canvas
                  ref={miniPreviewRef}
                  className="w-11 h-11 rounded-full border-2 border-primary/35 shadow-xs bg-surface"
                />
                <span className="font-medium">ตัวอย่างรูปโปรไฟล์ขนาดจริง</span>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="p-4 rounded-2xl bg-canvas/70 border border-hairline space-y-4 text-xs">
            {/* Zoom Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-ink-secondary">ซูมภาพ</span>
                <span className="font-mono font-semibold text-primary tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={!loadedImage || isBusy || zoom <= MIN_AVATAR_ZOOM}
                  onClick={() => applyTransformUpdate({ zoom: Math.round((zoom - 0.15) * 100) / 100 })}
                  aria-label="ซูมออก"
                  className="p-2 rounded-xl border border-hairline bg-surface hover:bg-surface-tonal disabled:opacity-40 text-ink-secondary transition"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={MIN_AVATAR_ZOOM}
                  max={MAX_AVATAR_ZOOM}
                  step={0.01}
                  disabled={!loadedImage || isBusy}
                  value={zoom}
                  onChange={(e) =>
                    applyTransformUpdate({ zoom: parseFloat(e.target.value) })
                  }
                  aria-label="ปรับระดับการซูม"
                  className="flex-1 accent-emerald-600 cursor-pointer"
                />
                <button
                  type="button"
                  disabled={!loadedImage || isBusy || zoom >= MAX_AVATAR_ZOOM}
                  onClick={() => applyTransformUpdate({ zoom: Math.round((zoom + 0.15) * 100) / 100 })}
                  aria-label="ซูมเข้า"
                  className="p-2 rounded-xl border border-hairline bg-surface hover:bg-surface-tonal disabled:opacity-40 text-ink-secondary transition"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Rotation & Flip */}
            <div className="space-y-2 pt-2 border-t border-hairline/70">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-ink-secondary">หมุนและกลับด้านภาพ</span>
                <span className="font-mono font-semibold text-primary tabular-nums">
                  {rotationDeg}°
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!loadedImage || isBusy}
                  onClick={() =>
                    applyTransformUpdate({ rotationDeg: rotationDeg - 90 })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-hairline bg-surface hover:bg-surface-tonal disabled:opacity-40 font-semibold text-ink-secondary transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>หมุนซ้าย 90°</span>
                </button>

                <button
                  type="button"
                  disabled={!loadedImage || isBusy}
                  onClick={() =>
                    applyTransformUpdate({ rotationDeg: rotationDeg + 90 })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-hairline bg-surface hover:bg-surface-tonal disabled:opacity-40 font-semibold text-ink-secondary transition"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>หมุนขวา 90°</span>
                </button>

                <button
                  type="button"
                  disabled={!loadedImage || isBusy}
                  onClick={() => setFlipHorizontal((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border font-semibold transition disabled:opacity-40 ${
                    flipHorizontal
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-hairline bg-surface hover:bg-surface-tonal text-ink-secondary"
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  <span>พลิกแนวนอน</span>
                </button>

                <button
                  type="button"
                  disabled={!loadedImage || isBusy}
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-hairline bg-surface hover:bg-surface-tonal disabled:opacity-40 font-semibold text-ink-muted hover:text-ink transition ml-auto"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>รีเซ็ต</span>
                </button>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] text-ink-muted shrink-0">-180°</span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  disabled={!loadedImage || isBusy}
                  value={rotationDeg}
                  onChange={(e) =>
                    applyTransformUpdate({
                      rotationDeg: parseInt(e.target.value, 10),
                    })
                  }
                  aria-label="หมุนปรับองศาภาพ"
                  className="flex-1 accent-emerald-600 cursor-pointer"
                />
                <span className="text-[11px] text-ink-muted shrink-0">+180°</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-hairline bg-canvas/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {onPickAnother ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onPickAnother}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline disabled:opacity-40 transition"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>เปลี่ยนรูปอื่น</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={isBusy}
              onClick={onCancel}
              className="px-4 py-2 rounded-full text-xs font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline disabled:opacity-40 transition"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={isBusy || !loadedImage || loadingImage}
              onClick={handleExportAndConfirm}
              className="px-5 py-2 rounded-full text-xs font-bold text-white bg-primary hover:bg-primary-hover disabled:opacity-50 inline-flex items-center gap-1.5 shadow-xs transition"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{uploading ? "กำลังบันทึก..." : "กำลังประมวลผล..."}</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>ครอบตัดและบันทึก</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
