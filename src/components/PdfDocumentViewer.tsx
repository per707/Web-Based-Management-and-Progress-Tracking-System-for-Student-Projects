"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface PdfDocumentViewerProps {
  url: string;
  title?: string;
  initialPage?: number;
  page?: number;
  onPageChange?: (page: number) => void;
  zoomPercent?: number;
  onZoomChange?: (zoom: number) => void;
  onDocumentLoaded?: (info: { numPages: number }) => void;
  showBuiltInControls?: boolean;
}

export function PdfDocumentViewer({
  url,
  title = "เอกสาร PDF",
  initialPage = 1,
  page: controlledPage,
  onPageChange,
  zoomPercent: controlledZoom,
  onZoomChange,
  onDocumentLoaded,
  showBuiltInControls = false,
}: PdfDocumentViewerProps) {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [internalPage, setInternalPage] = useState<number>(Math.max(1, initialPage));
  const [internalZoom, setInternalZoom] = useState<number>(100);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [isLoadingPdf, setIsLoadingPdf] = useState<boolean>(true);
  const [isRenderingPage, setIsRenderingPage] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const onDocumentLoadedRef = useRef(onDocumentLoaded);
  onDocumentLoadedRef.current = onDocumentLoaded;

  const isBlobUrl = url.startsWith("blob:");
  const currentPage = controlledPage ?? internalPage;
  const zoomPercent = controlledZoom ?? internalZoom;

  const setPage = (next: number) => {
    const clamped = Math.min(Math.max(1, next), Math.max(1, numPages));
    if (onPageChange) onPageChange(clamped);
    else setInternalPage(clamped);
  };

  const setZoom = (next: number) => {
    const clamped = Math.min(200, Math.max(60, next));
    if (onZoomChange) onZoomChange(clamped);
    else setInternalZoom(clamped);
  };

  // Measure container width and avoid fetching PDF when container is hidden (display: none)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const updateWidth = () => {
      const nextWidth = Math.round(el.clientWidth);
      setContainerWidth((prev) => (prev !== nextWidth ? nextWidth : prev));
    };

    updateWidth();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => {
        updateWidth();
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  // Load PDF once container is visible
  useEffect(() => {
    if (!url || containerWidth <= 0) return;

    let cancelled = false;
    let activeLoadingTask: { destroy: () => Promise<void> } | null = null;

    setIsLoadingPdf(true);
    setErrorMsg(null);
    setPdfDoc(null);
    setNumPages(0);

    const loadPdf = async () => {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) {
          throw new Error("ไม่สามารถเปิดไฟล์เอกสาร PDF ได้");
        }
        const buffer = await res.arrayBuffer();
        if (cancelled) return;

        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        activeLoadingTask = loadingTask;
        const loadedDoc = await loadingTask.promise;

        if (!cancelled) {
          setPdfDoc(loadedDoc);
          setNumPages(loadedDoc.numPages);
          if (controlledPage === undefined) {
            setInternalPage(Math.min(Math.max(1, initialPage), loadedDoc.numPages));
          }
          onDocumentLoadedRef.current?.({ numPages: loadedDoc.numPages });
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดเอกสาร PDF"
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingPdf(false);
        }
      }
    };

    loadPdf();

    return () => {
      cancelled = true;
      if (activeLoadingTask) {
        activeLoadingTask.destroy().catch(() => {});
      }
      setPdfDoc(null);
    };
  }, [url, containerWidth > 0]);

  // Reset scroll top when switching pages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0 });
    }
  }, [currentPage]);

  // Render active page onto HiDPI canvas fitted to available width
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || containerWidth <= 0) return;
    let cancelled = false;

    const renderPage = async () => {
      setIsRenderingPage(true);
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }

        const safePage = Math.min(Math.max(1, currentPage), numPages || 1);
        const page = await pdfDoc.getPage(safePage);
        if (cancelled || !canvasRef.current) return;

        const unscaledViewport = page.getViewport({ scale: 1 });
        const availableWidth = Math.max(260, containerWidth - 32);
        const fitScale = availableWidth / unscaledViewport.width;
        const cssScale = Math.min(3, Math.max(0.35, fitScale * (zoomPercent / 100)));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const cssViewport = page.getViewport({ scale: cssScale });
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        const canvas = canvasRef.current;
        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        const task = page.render({ canvas, viewport: renderViewport });
        renderTaskRef.current = task;
        await task.promise;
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
  }, [pdfDoc, numPages, currentPage, zoomPercent, containerWidth]);

  return (
    <div
      className="flex-1 min-h-0 flex flex-col bg-slate-100/90 overflow-hidden relative"
      aria-label={title}
    >
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-auto p-3 sm:p-4">
        {isLoadingPdf ? (
          <div className="h-full min-h-[280px] flex flex-col items-center justify-center gap-2.5 text-xs text-ink-muted">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <span>กำลังโหลดเอกสาร PDF...</span>
          </div>
        ) : errorMsg ? (
          <div className="h-full min-h-[280px] flex items-center justify-center p-4">
            <div className="max-w-sm w-full rounded-2xl bg-surface border border-hairline p-5 text-center space-y-3 shadow-xs">
              <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-ink">แสดงตัวอย่าง PDF ไม่สำเร็จ</p>
                <p className="text-xs text-ink-muted">{errorMsg}</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface border border-hairline hover:bg-canvas text-xs font-semibold text-primary transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>เปิดในแท็บใหม่</span>
                </a>
                <a
                  href={isBlobUrl ? url : `${url}?download=1`}
                  download={isBlobUrl ? `${title}.pdf` : undefined}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary hover:bg-primary-hover text-xs font-semibold text-white transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ดาวน์โหลดไฟล์</span>
                </a>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="mx-auto w-fit bg-white rounded-sm shadow-sm ring-1 ring-slate-900/5 overflow-hidden relative">
              <canvas ref={canvasRef} className="block" />
              {isRenderingPage && (
                <div className="pointer-events-none absolute inset-0 bg-white/40 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-primary" />
                </div>
              )}
            </div>

            {numPages > 1 && !showBuiltInControls && (
              <div className="inline-flex items-center gap-1 rounded-full bg-surface border border-hairline px-2 py-1 shadow-xs text-xs">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-ink-secondary hover:bg-canvas disabled:opacity-40 disabled:pointer-events-none font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>หน้าก่อนหน้า</span>
                </button>
                <span className="px-2 tabular-nums font-semibold text-ink">
                  หน้า {currentPage} จาก {numPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= numPages}
                  onClick={() => setPage(currentPage + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-ink-secondary hover:bg-canvas disabled:opacity-40 disabled:pointer-events-none font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                >
                  <span>หน้าถัดไป</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {showBuiltInControls && numPages > 0 && !errorMsg && (
        <div className="px-3 py-2.5 border-t border-hairline bg-surface flex items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 rounded-xl bg-canvas border border-hairline p-0.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
              aria-label="หน้าก่อนหน้า"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-secondary hover:bg-surface disabled:opacity-40 disabled:pointer-events-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 tabular-nums text-xs font-semibold text-ink">
              {currentPage} / {numPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= numPages}
              onClick={() => setPage(currentPage + 1)}
              aria-label="หน้าถัดไป"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-secondary hover:bg-surface disabled:opacity-40 disabled:pointer-events-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex items-center gap-0.5 rounded-xl bg-canvas border border-hairline p-0.5">
            <button
              type="button"
              disabled={zoomPercent <= 60}
              onClick={() => setZoom(zoomPercent - 20)}
              aria-label="ย่อขนาดเอกสาร"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-secondary hover:bg-surface disabled:opacity-40 disabled:pointer-events-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(100)}
              title="รีเซ็ตซูมเป็น 100%"
              className="min-w-[46px] px-1.5 h-8 rounded-lg text-xs font-semibold tabular-nums text-ink hover:bg-surface transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              disabled={zoomPercent >= 200}
              onClick={() => setZoom(zoomPercent + 20)}
              aria-label="ขยายขนาดเอกสาร"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-secondary hover:bg-surface disabled:opacity-40 disabled:pointer-events-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
