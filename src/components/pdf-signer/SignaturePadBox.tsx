"use client";

import React, { useEffect, useRef, useState } from "react";
import { BookmarkCheck, Eraser, Trash2, Upload } from "lucide-react";

interface SignaturePadBoxProps {
  inkColor?: string;
  onInkColorChange?: (color: string) => void;
  signatureDataUrl: string | null;
  onSignatureChange: (dataUrl: string | null, blob: Blob | null) => void;
  savedSignatureUrl?: string | null;
  saveForFuture: boolean;
  onSaveForFutureChange: (save: boolean) => void;
  onDeleteSavedSignature?: () => void;
  onError?: (msg: string | null) => void;
}

/**
 * Crops excess transparent padding around drawn signature strokes so it aligns
 * tightly and cleanly when placed over signature lines in a PDF.
 */
function trimTransparentCanvas(source: HTMLCanvasElement): HTMLCanvasElement | null {
  const ctx = source.getContext("2d");
  if (!ctx) return null;
  const { width, height } = source;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null; // Empty canvas
  }

  const pad = 8;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + pad * 2);

  const trimmed = document.createElement("canvas");
  trimmed.width = cropW;
  trimmed.height = cropH;
  const tCtx = trimmed.getContext("2d");
  if (!tCtx) return null;
  tCtx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return trimmed;
}

export function SignaturePadBox({
  inkColor = "#0f172a",
  signatureDataUrl,
  onSignatureChange,
  savedSignatureUrl,
  saveForFuture,
  onSaveForFutureChange,
  onDeleteSavedSignature,
  onError,
}: SignaturePadBoxProps) {
  const [sigMode, setSigMode] = useState<"saved" | "draw" | "upload">(
    savedSignatureUrl ? "saved" : "draw"
  );
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);

  // Sync mode if savedSignatureUrl arrives asynchronously
  useEffect(() => {
    if (savedSignatureUrl && !signatureDataUrl) {
      setSigMode("saved");
    }
  }, [savedSignatureUrl, signatureDataUrl]);

  useEffect(() => {
    if (sigMode !== "draw") return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || 300));
    const h = Math.max(104, Math.round(rect.height || 120));
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    }
  }, [sigMode]);

  const exportTrimmedCanvasToPng = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const trimmed = trimTransparentCanvas(canvas);
    if (!trimmed) {
      onSignatureChange(null, null);
      return;
    }
    const dataUrl = trimmed.toDataURL("image/png");
    trimmed.toBlob((blob) => {
      onSignatureChange(dataUrl, blob);
    }, "image/png");
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const { x, y } = getCanvasPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = sigCanvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    sigCanvasRef.current?.releasePointerCapture(e.pointerId);
    exportTrimmedCanvasToPng();
  };

  const clearPad = () => {
    const canvas = sigCanvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    onSignatureChange(null, null);
  };

  const handlePngUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "image/png" && !file.name.toLowerCase().endsWith(".png")) {
      onError?.("กรุณาเลือกไฟล์รูปลายเซ็นนามสกุล .png (แนะนำพื้นหลังโปร่งใส)");
      return;
    }
    onError?.(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onSignatureChange(reader.result, file);
      }
    };
    reader.readAsDataURL(file);
  };

  const useSavedSignature = () => {
    if (!savedSignatureUrl) return;
    setSigMode("saved");
    // Using server-stored saved signature URL directly (blob null -> API reads user.savedSignatureUrl)
    onSignatureChange(savedSignatureUrl, null);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-900" />
          หมึกสีดำมาตรฐาน
        </span>

        <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
          {savedSignatureUrl && (
            <button
              type="button"
              onClick={useSavedSignature}
              className={`px-2 py-1 rounded-md transition ${
                sigMode === "saved" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-500"
              }`}
            >
              ที่บันทึกไว้
            </button>
          )}
          <button
            type="button"
            onClick={() => setSigMode("draw")}
            className={`px-2.5 py-1 rounded-md transition ${
              sigMode === "draw" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-500"
            }`}
          >
            วาดสด
          </button>
          <button
            type="button"
            onClick={() => setSigMode("upload")}
            className={`px-2.5 py-1 rounded-md transition ${
              sigMode === "upload" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-500"
            }`}
          >
            อัปโหลด PNG
          </button>
        </div>
      </div>

      {sigMode === "saved" && savedSignatureUrl ? (
        <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-emerald-800 flex items-center gap-1">
              <BookmarkCheck className="w-3.5 h-3.5" />
              ลายเซ็นที่บันทึกไว้ในโปรไฟล์
            </span>
            {onDeleteSavedSignature && (
              <button
                type="button"
                onClick={() => {
                  onDeleteSavedSignature();
                  setSigMode("draw");
                }}
                className="text-rose-600 hover:underline flex items-center gap-0.5 font-semibold"
              >
                <Trash2 className="w-3 h-3" />
                ลบ
              </button>
            )}
          </div>
          <div className="p-2 rounded-lg bg-white border border-emerald-100 flex justify-center">
            <img
              src={savedSignatureUrl}
              alt="Saved signature"
              className="max-h-20 object-contain"
            />
          </div>
        </div>
      ) : sigMode === "draw" ? (
        <div className="space-y-1.5">
          <div className="relative rounded-xl border border-slate-300 bg-slate-50/60 overflow-hidden">
            <canvas
              ref={sigCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-28 touch-none cursor-crosshair block"
            />
            {!signatureDataUrl && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                วาดลายเซ็นที่นี่ (ตัดขอบโปร่งใสอัตโนมัติ)...
              </span>
            )}
          </div>
          <div className="flex justify-between items-center text-[11px]">
            <span className="text-slate-400">PNG พื้นหลังโปร่งใส (Auto-Trim)</span>
            <button
              type="button"
              onClick={clearPad}
              className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-semibold px-2 py-0.5 rounded hover:bg-rose-50"
            >
              <Eraser className="w-3.5 h-3.5" />
              ล้างกระดาน
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <label className="flex flex-col items-center justify-center gap-1.5 border border-dashed border-slate-300 rounded-xl p-3 cursor-pointer bg-slate-50 hover:bg-slate-100 text-xs text-slate-600">
            <Upload className="w-4 h-4 text-slate-500" />
            <span>เลือกไฟล์ลายเซ็น .png (พื้นหลังโปร่งใส)</span>
            <input
              type="file"
              accept="image/png,.png"
              onChange={handlePngUpload}
              className="hidden"
            />
          </label>
          {signatureDataUrl && (
            <div className="p-2 border border-slate-200 rounded-xl bg-slate-50 flex justify-center">
              <img
                src={signatureDataUrl}
                alt="Signature preview"
                className="max-h-20 object-contain"
              />
            </div>
          )}
        </div>
      )}

      {sigMode !== "saved" && (
        <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer pt-0.5">
          <input
            type="checkbox"
            checked={saveForFuture}
            onChange={(e) => onSaveForFutureChange(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600"
          />
          <span>บันทึกลายเซ็นนี้ไว้ใช้ครั้งถัดไป (ไม่ต้องวาดใหม่ทุกกลุ่ม)</span>
        </label>
      )}
    </div>
  );
}
