"use client";

import React, { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { clampRatio, PlacementItem } from "@/lib/pdf-signing";

interface InteractivePdfCanvasProps {
  pdfDoc: PDFDocumentProxy | null;
  numPages: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  placements: PlacementItem[];
  onPlacementsChange: React.Dispatch<React.SetStateAction<PlacementItem[]>>;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  signatureDataUrl: string | null;
  defaultInkColor?: string;
  zoomPercent?: number;
  onZoomChange?: (zoom: number) => void;
  hideToolbar?: boolean;
  baseWidthPx?: number;
}

type DragState = {
  id: string;
  mode: "move" | "resize";
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
};

export function InteractivePdfCanvas({
  pdfDoc,
  numPages,
  currentPage,
  onPageChange,
  placements,
  onPlacementsChange,
  selectedId,
  onSelectId,
  signatureDataUrl,
  defaultInkColor = "#0f172a",
  zoomPercent: controlledZoom,
  onZoomChange,
  hideToolbar = false,
  baseWidthPx = 820,
}: InteractivePdfCanvasProps) {
  const [internalZoom, setInternalZoom] = useState<number>(100);
  const zoomPercent = controlledZoom ?? internalZoom;
  const setZoomPercent = (updater: number | ((prev: number) => number)) => {
    const next = typeof updater === "function" ? updater(zoomPercent) : updater;
    if (onZoomChange) onZoomChange(next);
    else setInternalZoom(next);
  };
  const [pageRenderSize, setPageRenderSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [isRenderingPage, setIsRenderingPage] = useState<boolean>(false);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfOverlayRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const targetWidth = Math.round(baseWidthPx * (zoomPercent / 100));

  useEffect(() => {
    if (!pdfDoc || !pdfCanvasRef.current) return;
    let cancelled = false;

    const renderPage = async () => {
      setIsRenderingPage(true);
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }

        const safePageNum = Math.min(Math.max(1, currentPage), numPages || 1);
        const page = await pdfDoc.getPage(safePageNum);
        if (cancelled || !pdfCanvasRef.current) return;

        const unscaledViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(2.4, Math.max(0.75, targetWidth / unscaledViewport.width));
        const viewport = page.getViewport({ scale });

        const canvas = pdfCanvasRef.current;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        const task = page.render({ canvas, viewport });
        renderTaskRef.current = task;
        await task.promise;

        if (!cancelled) {
          setPageRenderSize({ width: viewport.width, height: viewport.height });
        }
      } catch (err: unknown) {
        const name =
          err && typeof err === "object" && "name" in err
            ? (err as { name?: string }).name
            : "";
        if (name !== "RenderingCancelledException") {
          console.error("Error rendering PDF page:", err);
        }
      } finally {
        if (!cancelled) {
          setIsRenderingPage(false);
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [pdfDoc, currentPage, numPages, targetWidth]);

  // Drag / resize pointer tracking
  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      const overlay = pdfOverlayRef.current;
      if (!overlay) return;
      const rect = overlay.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dxRatio = (e.clientX - dragState.startClientX) / rect.width;
      const dyRatio = (e.clientY - dragState.startClientY) / rect.height;

      onPlacementsChange((prev) =>
        prev.map((item) => {
          if (item.id !== dragState.id) return item;
          if (dragState.mode === "move") {
            return {
              ...item,
              xRatio: clampRatio(dragState.origX + dxRatio, 0, 1 - item.widthRatio),
              yRatio: clampRatio(dragState.origY + dyRatio, 0, 1 - item.heightRatio),
            };
          }
          return {
            ...item,
            widthRatio: clampRatio(dragState.origW + dxRatio, 0.02, 1 - item.xRatio),
            heightRatio: clampRatio(dragState.origH + dyRatio, 0.015, 1 - item.yRatio),
          };
        })
      );
    };

    const handleUp = () => {
      setDragState(null);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [dragState, onPlacementsChange]);

  // Keyboard shortcuts for selected item: Delete/Backspace to remove, Ctrl+D / Cmd+D to duplicate
  useEffect(() => {
    if (!selectedId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        onPlacementsChange((prev) => prev.filter((p) => p.id !== selectedId));
        onSelectId(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        let nextId: string | null = null;
        onPlacementsChange((prev) => {
          const source = prev.find((p) => p.id === selectedId);
          if (!source) return prev;
          const id = `${source.kind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          nextId = id;
          const cloned: PlacementItem = {
            ...source,
            id,
            xRatio: clampRatio(source.xRatio + 0.02, 0, 1 - source.widthRatio),
            yRatio: clampRatio(source.yRatio + 0.025, 0, 1 - source.heightRatio),
          };
          return [...prev, cloned];
        });
        if (nextId) onSelectId(nextId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId, onPlacementsChange, onSelectId]);

  const startDrag = (e: React.PointerEvent, item: PlacementItem, mode: "move" | "resize") => {
    e.stopPropagation();
    e.preventDefault();
    onSelectId(item.id);
    setDragState({
      id: item.id,
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: item.xRatio,
      origY: item.yRatio,
      origW: item.widthRatio,
      origH: item.heightRatio,
    });
  };

  const removePlacement = (id: string) => {
    onPlacementsChange((prev) => prev.filter((p) => p.id !== id));
    if (selectedId === id) onSelectId(null);
  };

  const duplicatePlacement = (item: PlacementItem) => {
    const id = `${item.kind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const cloned: PlacementItem = {
      ...item,
      id,
      xRatio: clampRatio(item.xRatio + 0.02, 0, 1 - item.widthRatio),
      yRatio: clampRatio(item.yRatio + 0.025, 0, 1 - item.heightRatio),
    };
    onPlacementsChange((prev) => [...prev, cloned]);
    onSelectId(id);
  };

  const currentPagePlacements = placements.filter((p) => p.pageIndex === currentPage - 1);

  return (
    <div className={hideToolbar ? "w-full flex flex-col items-center" : "space-y-3"}>
      {/* Toolbar: Quick Page Selector + Zoom Controls (optional when hosted in Full-Screen Workspace) */}
      {!hideToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={zoomPercent <= 75}
              onClick={() => setZoomPercent((z) => Math.max(75, z - 15))}
              title="ย่อขนาดหน้ากระดาษ"
              className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-bold text-slate-700 min-w-[44px] text-center">
              {zoomPercent}%
            </span>
            <button
              type="button"
              disabled={zoomPercent >= 160}
              onClick={() => setZoomPercent((z) => Math.min(160, z + 15))}
              title="ขยายขนาดหน้ากระดาษ"
              className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {numPages > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                aria-label="หน้าก่อนหน้า"
                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                value={currentPage}
                onChange={(e) => onPageChange(Number(e.target.value))}
                aria-label="เลือกหน้าที่ต้องการ"
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 font-bold text-slate-800"
              >
                {Array.from({ length: numPages }, (_, idx) => idx + 1).map((pg) => {
                  const countOnPage = placements.filter((p) => p.pageIndex === pg - 1).length;
                  return (
                    <option key={pg} value={pg}>
                      หน้า {pg} / {numPages}
                      {pg === numPages ? " (หน้าสุดท้าย)" : ""}
                      {countOnPage > 0 ? ` • วางแล้ว ${countOnPage}` : ""}
                    </option>
                  );
                })}
              </select>

              <button
                type="button"
                disabled={currentPage >= numPages}
                onClick={() => onPageChange(Math.min(numPages, currentPage + 1))}
                aria-label="หน้าถัดไป"
                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Interactive PDF Viewport */}
      <div
        className={
          hideToolbar
            ? "inline-flex justify-center"
            : "overflow-auto bg-slate-200/70 rounded-2xl p-3 flex justify-center max-h-[66vh]"
        }
      >
        <div
          ref={pdfOverlayRef}
          onPointerDown={() => onSelectId(null)}
          className="relative shadow-2xl ring-1 ring-slate-900/10 bg-white select-none shrink-0"
          style={{
            width: pageRenderSize.width ? `${pageRenderSize.width}px` : "auto",
            height: pageRenderSize.height ? `${pageRenderSize.height}px` : "auto",
          }}
        >
          <canvas ref={pdfCanvasRef} className="block w-full h-auto" />

          {isRenderingPage && (
            <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
            </div>
          )}

          {currentPagePlacements.map((item) => {
            const isSelected = item.id === selectedId;
            const boxPixelHeight = item.heightRatio * (pageRenderSize.height || 900);
            const isTallText = item.kind === "TEXT" && (boxPixelHeight >= 34 || (item.text || "").includes("\n"));

            return (
              <div
                key={item.id}
                onPointerDown={(e) => startDrag(e, item, "move")}
                style={{
                  left: `${item.xRatio * 100}%`,
                  top: `${item.yRatio * 100}%`,
                  width: `${item.widthRatio * 100}%`,
                  height: `${item.heightRatio * 100}%`,
                }}
                className={`absolute cursor-move touch-none flex items-center justify-center group ${
                  isSelected
                    ? "ring-2 ring-indigo-600 bg-indigo-500/10 z-20"
                    : "ring-1 ring-dashed ring-indigo-400/90 hover:ring-indigo-600 bg-indigo-500/5 z-10"
                }`}
              >
                {item.kind === "SIGNATURE" && signatureDataUrl && (
                  <img
                    src={signatureDataUrl}
                    alt="Placed signature"
                    draggable={false}
                    className="w-full h-full object-contain pointer-events-none"
                  />
                )}

                {item.kind === "CHECKMARK" && (
                  <Check
                    className="w-full h-full pointer-events-none"
                    style={{ color: item.colorHex || defaultInkColor }}
                    strokeWidth={3}
                  />
                )}

                {item.kind === "CROSSMARK" && (
                  <X
                    className="w-full h-full pointer-events-none"
                    style={{ color: item.colorHex || defaultInkColor }}
                    strokeWidth={3}
                  />
                )}

                {item.kind === "TEXT" && (
                  <span
                    className={`w-full pointer-events-none px-1 ${
                      isTallText
                        ? "text-left whitespace-pre-wrap break-words leading-snug self-start pt-0.5 overflow-hidden"
                        : "text-center font-medium leading-none truncate"
                    }`}
                    style={{
                      color: item.colorHex || defaultInkColor,
                      fontSize: isTallText
                        ? `${Math.max(10, Math.min(15, Math.round(boxPixelHeight * 0.24)))}px`
                        : `${Math.max(10, Math.min(18, Math.round(boxPixelHeight * 0.56)))}px`,
                    }}
                  >
                    {item.text}
                  </span>
                )}

                <div
                  className={`absolute -top-3 -right-2.5 flex items-center gap-1 transition ${
                    isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                  }`}
                >
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicatePlacement(item);
                    }}
                    title="คัดลอกขนาดเท่าเดิม (หรือกด Ctrl+D)"
                    className="w-5 h-5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center shadow-sm"
                  >
                    <Copy className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      removePlacement(item.id);
                    }}
                    title="ลบรายการนี้ (หรือกด Delete)"
                    className="w-5 h-5 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-sm"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>

                <div
                  onPointerDown={(e) => startDrag(e, item, "resize")}
                  title="ลากมุมนี้เพื่อย่อ/ขยาย"
                  className={`absolute -bottom-1.5 -right-1.5 w-4 h-4 rounded-sm bg-indigo-600 border-2 border-white cursor-nwse-resize touch-none shadow-xs transition ${
                    isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                  }`}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
