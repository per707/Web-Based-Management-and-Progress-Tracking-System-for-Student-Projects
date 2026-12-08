"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { MAX_COMMENT_LENGTH } from "@/lib/textLimits";
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Eye,
  Loader2,
  PenTool,
  Trash2,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { getThaiDateText, PlacementItem } from "@/lib/pdf-signing";
import { SignaturePadBox } from "@/components/pdf-signer/SignaturePadBox";
import { InteractivePdfCanvas } from "@/components/pdf-signer/InteractivePdfCanvas";
import { PdfDocumentViewer } from "@/components/PdfDocumentViewer";

export type Tk1SignStage =
  | "ADVISOR_ACCEPT"
  | "INSTRUCTOR_APPROVE"
  | "DEPT_HEAD_APPROVE";

export type PdfSignStage =
  | Tk1SignStage
  | "TK2_ADVISOR_SIGN"
  | "TK2_INSTRUCTOR_SIGN";

interface PdfSignerModalProps {
  open: boolean;
  onClose: () => void;
  onSigned?: () => void;
  groupId: string;
  groupCode?: string | null;
  projectTitle?: string;
  pdfUrl: string;
  stage: PdfSignStage;
  signerName: string;
  defaultComment?: string;
  endpoint?: string;
  submissionId?: string;
  documentTitle?: string;
  showLateToggle?: boolean;
  defaultIsLate?: boolean;
  lateHintText?: string;
}

const STAGE_META: Record<
  PdfSignStage,
  { badge: string; title: string; submitLabel: string }
> = {
  ADVISOR_ACCEPT: {
    badge: "ด่าน 1/3 • อาจารย์ที่ปรึกษา",
    title: "ลงนามรับรองแบบ ทค.1 และตอบรับเป็นที่ปรึกษา",
    submitLabel: "ประทับลายเซ็นและตอบรับกลุ่ม (1/3)",
  },
  INSTRUCTOR_APPROVE: {
    badge: "ด่าน 2/3 • อาจารย์ประจำวิชา",
    title: "ลงนามอนุมัติแบบ ทค.1 (อาจารย์ประจำวิชา)",
    submitLabel: "ประทับลายเซ็นและอนุมัติ (2/3)",
  },
  DEPT_HEAD_APPROVE: {
    badge: "ด่าน 3/3 • หัวหน้าแผนกวิชา",
    title: "ลงนามอนุมัติขั้นสุดท้ายแบบ ทค.1 (หัวหน้าแผนก)",
    submitLabel: "ประทับลายเซ็นและอนุมัติครบ 3/3",
  },
  TK2_ADVISOR_SIGN: {
    badge: "ขั้นที่ 1 • อาจารย์ที่ปรึกษา",
    title: "ลงนามเห็นชอบแบบ ทค.2",
    submitLabel: "ประทับลายเซ็นและส่งต่อ",
  },
  TK2_INSTRUCTOR_SIGN: {
    badge: "ขั้นที่ 2 • อาจารย์ประจำวิชา",
    title: "ลงนามอนุมัติแบบ ทค.2",
    submitLabel: "ประทับลายเซ็นและอนุมัติ",
  },
};

export function PdfSignerModal({
  open,
  onClose,
  onSigned,
  groupId,
  groupCode,
  projectTitle,
  pdfUrl,
  stage,
  signerName,
  defaultComment = "",
  endpoint = "/api/tk1/sign",
  submissionId,
  documentTitle,
  showLateToggle = false,
  defaultIsLate = false,
  lateHintText,
}: PdfSignerModalProps) {
  const router = useRouter();
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [isLoadingPdf, setIsLoadingPdf] = useState<boolean>(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState<boolean>(false);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Signature state (standard black ink only)
  const [inkColor, setInkColor] = useState<string>("#0f172a");
  const [savedSignatureUrl, setSavedSignatureUrl] = useState<string | null>(null);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [signatureBlob, setSignatureBlob] = useState<Blob | null>(null);
  const [saveForFuture, setSaveForFuture] = useState<boolean>(true);
  const [isSigEditorOpen, setIsSigEditorOpen] = useState<boolean>(true);

  // Placements & Text Stamp Inputs
  const [placements, setPlacements] = useState<PlacementItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState<string>(`(${signerName})`);
  const [dateInput, setDateInput] = useState<string>(getThaiDateText());
  const [customTextInput, setCustomTextInput] = useState<string>(
    defaultComment || "อนุมัติตามเสนอ"
  );
  const [isLateChecked, setIsLateChecked] = useState<boolean>(defaultIsLate);

  // Load teacher's saved signature & PDF when modal opens
  useEffect(() => {
    if (!open || !pdfUrl) return;
    let cancelled = false;
    let activeLoadingTask: { destroy: () => Promise<void> } | null = null;

    setErrorMsg(null);
    setPlacements([]);
    setSelectedId(null);
    setNameInput(`(${signerName})`);
    setDateInput(getThaiDateText());
    setCustomTextInput(defaultComment || "อนุมัติตามเสนอ");
    setIsLateChecked(defaultIsLate);

    const init = async () => {
      setIsLoadingPdf(true);
      try {
        // 1. Load saved personal signature if exists
        const sigRes = await fetch("/api/signatures", { cache: "no-store" });
        if (sigRes.ok) {
          const sigData = await sigRes.json();
          if (!cancelled && sigData?.savedSignatureUrl) {
            setSavedSignatureUrl(sigData.savedSignatureUrl);
            setSignatureDataUrl(sigData.savedSignatureUrl);
            setSignatureBlob(null);
            // Collapse drawing pad automatically when teacher already has a saved signature
            setIsSigEditorOpen(false);
          } else if (!cancelled) {
            setIsSigEditorOpen(true);
          }
        }

        // 2. Fetch current PDF from protected route
        const pdfRes = await fetch(pdfUrl, { cache: "no-store" });
        if (!pdfRes.ok) {
          throw new Error("ไม่สามารถเปิดไฟล์ PDF ของกลุ่มนี้ได้");
        }
        const pdfArrayBuf = await pdfRes.arrayBuffer();

        // 3. Load via pdfjs-dist dynamically on client
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(pdfArrayBuf) });
        activeLoadingTask = loadingTask;
        const loadedDoc = await loadingTask.promise;

        if (!cancelled) {
          setPdfDoc(loadedDoc);
          setNumPages(loadedDoc.numPages);
          // Auto-jump to last page (where signatures normally live in ทค.1!)
          setCurrentPage(loadedDoc.numPages);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดไฟล์ PDF"
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingPdf(false);
        }
      }
    };

    init();

    return () => {
      cancelled = true;
      if (activeLoadingTask) {
        activeLoadingTask.destroy().catch(() => {});
      }
      setPdfDoc(null);
    };
  }, [open, pdfUrl, signerName, defaultComment, defaultIsLate]);

  // Revoke preview blob URL whenever it changes or component unmounts
  useEffect(() => {
    return () => {
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
      }
    };
  }, [previewBlobUrl]);

  // Lock background page scroll & allow Escape to close preview first, then workspace
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        if (previewBlobUrl) {
          setPreviewBlobUrl(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, isSubmitting, previewBlobUrl, onClose]);

  if (!open) return null;

  const meta = STAGE_META[stage];
  const selectedPlacement = placements.find((p) => p.id === selectedId) || null;

  const addPlacement = (
    kind: PlacementItem["kind"],
    opts?: { text?: string; w?: number; h?: number }
  ) => {
    setErrorMsg(null);
    if (kind === "SIGNATURE" && !signatureDataUrl) {
      setErrorMsg("กรุณาวาดหรืออัปโหลดรูปลายเซ็น PNG ทางด้านซ้ายก่อนวางลงเอกสาร");
      return;
    }

    const offset = (placements.filter((p) => p.pageIndex === currentPage - 1).length % 5) * 0.025;
    const newItem: PlacementItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      pageIndex: Math.max(0, currentPage - 1),
      xRatio: Math.min(0.65, 0.35 + offset),
      yRatio: Math.min(0.78, 0.55 + offset),
      widthRatio:
        opts?.w ??
        (kind === "SIGNATURE"
          ? 0.2
          : kind === "CHECKMARK" || kind === "CROSSMARK"
          ? 0.032
          : 0.24),
      heightRatio:
        opts?.h ??
        (kind === "SIGNATURE"
          ? 0.055
          : kind === "CHECKMARK" || kind === "CROSSMARK"
          ? 0.025
          : 0.03),
      text: opts?.text,
      colorHex: inkColor,
    };

    setPlacements((prev) => [...prev, newItem]);
    setSelectedId(newItem.id);
  };

  const handleDeleteSavedSignature = async () => {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/signatures", { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setErrorMsg(data?.error || "ไม่สามารถลบลายเซ็นที่บันทึกไว้ได้");
        return;
      }
      setSavedSignatureUrl(null);
      setSignatureDataUrl(null);
      setSignatureBlob(null);
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์ขณะลบลายเซ็น");
    }
  };

  const buildSignFormData = (preview: boolean) => {
    const fd = new FormData();
    fd.append("groupId", groupId);
    if (submissionId) {
      fd.append("submissionId", submissionId);
    }
    fd.append("stage", stage);
    fd.append("placements", JSON.stringify(placements));
    fd.append("saveSignature", String(saveForFuture));
    if (showLateToggle) {
      fd.append("isLate", String(isLateChecked));
    }
    if (preview) {
      fd.append("preview", "true");
    }
    if (customTextInput.trim()) {
      fd.append("comment", customTextInput.trim());
    }
    if (signatureBlob) {
      fd.append("signature", signatureBlob, "signature.png");
    }
    return fd;
  };

  const handleOpenPreview = async () => {
    if (placements.length === 0) {
      setErrorMsg("กรุณาวางลายเซ็นหรือเครื่องหมายอย่างน้อย 1 รายการก่อนดูตัวอย่าง PDF");
      return;
    }

    setErrorMsg(null);
    setIsLoadingPreview(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        body: buildSignFormData(true),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setErrorMsg(data?.error || "ไม่สามารถสร้างตัวอย่าง PDF ได้ กรุณาลองใหม่อีกครั้ง");
        return;
      }

      const blob = await res.blob();
      const nextUrl = URL.createObjectURL(blob);
      setPreviewBlobUrl(nextUrl);
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleConfirmSign = async () => {
    if (placements.length === 0) {
      setErrorMsg("กรุณาวางลายเซ็นหรือเครื่องหมายอย่างน้อย 1 รายการบนเอกสาร PDF ก่อนกดยืนยัน");
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        body: buildSignFormData(false),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || data?.error) {
        setErrorMsg(data?.error || "ไม่สามารถบันทึกการลงนามลงไฟล์ PDF ได้");
        return;
      }

      setPreviewBlobUrl(null);
      router.refresh();
      onSigned?.();
      onClose();
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentPagePlacementCount = placements.filter(
    (p) => p.pageIndex === currentPage - 1
  ).length;

  const renderPageAndZoomControls = (compact = false) => (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      {/* Zoom Controls */}
      <div className="flex items-center gap-0.5 bg-slate-100 rounded-lg p-0.5 border border-slate-200/80">
        <button
          type="button"
          disabled={zoomPercent <= 75}
          onClick={() => setZoomPercent((z) => Math.max(75, z - 15))}
          title="ย่อขนาดหน้ากระดาษ"
          className="p-1.5 rounded-md hover:bg-white text-slate-700 disabled:opacity-40 transition"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="font-bold text-slate-700 min-w-[40px] text-center text-[11px]">
          {zoomPercent}%
        </span>
        <button
          type="button"
          disabled={zoomPercent >= 160}
          onClick={() => setZoomPercent((z) => Math.min(160, z + 15))}
          title="ขยายขนาดหน้ากระดาษ"
          className="p-1.5 rounded-md hover:bg-white text-slate-700 disabled:opacity-40 transition"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick Page Selector */}
      {numPages > 0 && (
        <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5 border border-slate-200/80">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            aria-label="หน้าก่อนหน้า"
            className="p-1.5 rounded-md hover:bg-white text-slate-700 disabled:opacity-40 transition"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <select
            value={currentPage}
            onChange={(e) => setCurrentPage(Number(e.target.value))}
            aria-label="เลือกหน้าที่ต้องการ"
            className={`px-2 py-1 rounded-md bg-white border border-slate-200/90 font-bold text-slate-800 ${
              compact ? "text-[11px]" : "text-xs"
            }`}
          >
            {Array.from({ length: numPages }, (_, idx) => idx + 1).map((pg) => {
              const countOnPage = placements.filter((p) => p.pageIndex === pg - 1).length;
              return (
                <option key={pg} value={pg}>
                  หน้า {pg} / {numPages}
                  {pg === numPages ? " (สุดท้าย)" : ""}
                  {countOnPage > 0 ? ` • ${countOnPage}` : ""}
                </option>
              );
            })}
          </select>

          <button
            type="button"
            disabled={currentPage >= numPages}
            onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
            aria-label="หน้าถัดไป"
            className="p-1.5 rounded-md hover:bg-white text-slate-700 disabled:opacity-40 transition"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
      className="fixed inset-0 z-[90] bg-slate-200 flex flex-col overflow-hidden animate-in fade-in duration-150"
    >
      {/* =====================================================================
          TOP COMMAND BAR (Single sleek row: Back | Doc Info | Page/Zoom | Submit)
         ===================================================================== */}
      <header className="min-h-14 px-3 sm:px-5 py-2 bg-white border-b border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-2.5 shrink-0 z-20">
        {/* Left: Back + Context */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1 lg:flex-initial">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 transition shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>ย้อนกลับ</span>
          </button>

          <div className="min-w-0 border-l border-slate-200 pl-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200 shrink-0">
                {meta.badge}
              </span>
              {groupCode && (
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                  {groupCode}
                </span>
              )}
            </div>
            <h3 className="text-xs sm:text-sm font-black text-slate-900 truncate mt-0.5 max-w-[260px] sm:max-w-[340px] xl:max-w-[420px]">
              {documentTitle || projectTitle || meta.title}
            </h3>
          </div>
        </div>

        {/* Center (Desktop): Page Selector & Zoom Controls */}
        <div className="hidden lg:flex items-center">{renderPageAndZoomControls(false)}</div>

        {/* Right: Preview + Primary Submit CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isSubmitting || isLoadingPreview || isLoadingPdf || placements.length === 0}
            onClick={handleOpenPreview}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 disabled:opacity-45 flex items-center gap-1.5 transition"
          >
            {isLoadingPreview ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>กำลังสร้างตัวอย่าง...</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>ดูตัวอย่าง PDF</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isSubmitting || isLoadingPreview || isLoadingPdf || placements.length === 0}
            onClick={handleConfirmSign}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 shadow-sm flex items-center gap-1.5 transition"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>กำลังประทับลายเซ็น...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {meta.submitLabel} ({placements.length})
                </span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Error Banner (non-intrusive strip under Top Bar) */}
      {errorMsg && (
        <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs text-rose-700 font-semibold flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 rounded-lg hover:bg-rose-100 text-rose-600"
            aria-label="ปิดข้อความแจ้งเตือน"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* =====================================================================
          MAIN SPLIT-PANE WORKSPACE (Independent Scroll: Left Tool Rail + Right A4)
         ===================================================================== */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* LEFT TOOL RAIL (Pinned on Desktop, Scrollable independently) */}
        <aside className="w-full lg:w-[320px] xl:w-[340px] bg-white border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto shrink-0 max-h-[42vh] lg:max-h-none p-4 space-y-4">
          {/* 1. Compact Collapsible Signature Card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 overflow-hidden">
            <div className="px-3.5 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-black text-slate-800">
                <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-[11px]">
                  1
                </span>
                <span>ลายเซ็นอาจารย์</span>
              </div>

              {signatureDataUrl && (
                <button
                  type="button"
                  onClick={() => setIsSigEditorOpen((v) => !v)}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-0.5"
                >
                  <span>{isSigEditorOpen ? "ซ่อนกระดาน" : "เปลี่ยนลายเซ็น"}</span>
                  {isSigEditorOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            {!isSigEditorOpen && signatureDataUrl ? (
              <div className="p-3 space-y-2">
                <div className="h-14 rounded-xl bg-white border border-emerald-200/90 flex items-center justify-center p-1.5">
                  <img
                    src={signatureDataUrl}
                    alt="ลายเซ็นที่พร้อมใช้งาน"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>
                      {savedSignatureUrl && !signatureBlob
                        ? "ใช้ลายเซ็นที่บันทึกไว้"
                        : "ลายเซ็นพร้อมวางแล้ว"}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSigEditorOpen(true)}
                    className="font-semibold text-slate-500 hover:text-indigo-700 underline"
                  >
                    วาดใหม่ / อัปโหลด
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3.5 bg-white">
                <SignaturePadBox
                  inkColor={inkColor}
                  onInkColorChange={setInkColor}
                  signatureDataUrl={signatureDataUrl}
                  onSignatureChange={(dataUrl, blob) => {
                    setSignatureDataUrl(dataUrl);
                    setSignatureBlob(blob);
                  }}
                  savedSignatureUrl={savedSignatureUrl}
                  saveForFuture={saveForFuture}
                  onSaveForFutureChange={setSaveForFuture}
                  onDeleteSavedSignature={handleDeleteSavedSignature}
                  onError={setErrorMsg}
                />
              </div>
            )}
          </div>

          {/* 2. Stamp & Annotation Controls */}
          <div className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-black text-slate-800">
                <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-[11px]">
                  2
                </span>
                <span>เพิ่มรายการลงหน้า {currentPage}</span>
              </div>
              {currentPagePlacementCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPlacements((prev) =>
                      prev.filter((p) => p.pageIndex !== currentPage - 1)
                    );
                    setSelectedId(null);
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:text-rose-800 inline-flex items-center gap-0.5"
                  title="ล้างรายการทั้งหมดในหน้านี้"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>ล้างหน้านี้</span>
                </button>
              )}
            </div>

            {/* Primary Stamp Button (Full width — never cramped) */}
            <button
              type="button"
              onClick={() => addPlacement("SIGNATURE")}
              className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center gap-2 shadow-xs transition"
            >
              <PenTool className="w-4 h-4" />
              <span>วางลายเซ็นลงหน้า {currentPage}</span>
            </button>

            {/* Secondary Marks (Clean 2-col row) */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => addPlacement("CHECKMARK")}
                className="py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 shadow-2xs transition"
              >
                <Check className="w-3.5 h-3.5" />
                <span>เครื่องหมาย ✓</span>
              </button>
              <button
                type="button"
                onClick={() => addPlacement("CROSSMARK")}
                className="py-2 px-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center justify-center gap-1.5 shadow-2xs transition"
              >
                <X className="w-3.5 h-3.5" />
                <span>กากบาท ✕</span>
              </button>
            </div>

            {/* Text Stamps: Name, Date, Comment */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  onClick={() => addPlacement("TEXT", { text: nameInput, w: 0.24, h: 0.028 })}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold shrink-0 transition"
                >
                  + ชื่อ
                </button>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  onClick={() => addPlacement("TEXT", { text: dateInput, w: 0.16, h: 0.025 })}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold shrink-0 transition"
                >
                  + วันที่
                </button>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={MAX_COMMENT_LENGTH}
                  value={customTextInput}
                  onChange={(e) => setCustomTextInput(e.target.value)}
                  placeholder="ความเห็น / ข้อความเพิ่มเติม..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    addPlacement("TEXT", {
                      text: customTextInput,
                      w: 0.36,
                      h: customTextInput.length > 35 ? 0.065 : 0.03,
                    })
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 font-bold shrink-0 flex items-center gap-1 transition"
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>ข้อความ</span>
                </button>
              </div>
            </div>

            {/* Inline Editor for Selected TEXT Placement */}
            {selectedPlacement?.kind === "TEXT" && (
              <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-1.5">
                <label className="block font-bold text-indigo-900 text-[11px]">
                  แก้ไขข้อความที่เลือกอยู่:
                </label>
                <textarea
                  rows={2}
                  maxLength={MAX_COMMENT_LENGTH}
                  value={selectedPlacement.text || ""}
                  onChange={(e) =>
                    setPlacements((prev) =>
                      prev.map((p) =>
                        p.id === selectedPlacement.id ? { ...p, text: e.target.value } : p
                      )
                    )
                  }
                  className="w-full p-2 rounded-lg border border-indigo-200 bg-white text-xs"
                />
              </div>
            )}
          </div>

          {showLateToggle && (
            <div
              className={`p-3 rounded-2xl border text-xs space-y-1.5 ${
                isLateChecked
                  ? "bg-amber-50 border-amber-300 text-amber-950"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              }`}
            >
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isLateChecked}
                  onChange={(e) => setIsLateChecked(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span className="font-bold leading-snug">
                  บันทึกว่าส่งล่าช้า
                </span>
              </label>
              {lateHintText && (
                <p className="text-[11px] leading-relaxed opacity-85 pl-6">
                  {lateHintText}
                </p>
              )}
            </div>
          )}

          {/* Quick Tips Footer inside Left Rail */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-500 space-y-1 leading-relaxed">
            <p className="font-bold text-slate-700">วิธีใช้งานด่วน:</p>
            <p>• กดปุ่มเพิ่มรายการด้านบน แล้วลากวางตรงจุดที่ต้องการ</p>
            <p>• ดึงจุดสีน้ำเงินมุมขวาล่างเพื่อย่อ/ขยาย • กดปุ่มคัดลอก (Ctrl+D) เพื่อใช้ขนาดเท่าเดิม • กด Delete เพื่อลบ</p>
            <p>• ระบบฝังลายเซ็นลงไฟล์ PDF จริงและส่งต่อขั้นตอนถัดไปทันที</p>
          </div>
        </aside>

        {/* RIGHT MAIN DOCUMENT VIEWPORT (Full height, independent scroll!) */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-slate-200/90 overflow-hidden">
          {/* Mobile / Tablet Page & Zoom Sub-bar */}
          <div className="lg:hidden px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
            {renderPageAndZoomControls(true)}
            <span className="text-[11px] font-bold text-slate-600 shrink-0">
              วางแล้ว {placements.length}
            </span>
          </div>

          {/* Scrollable A4 Document Stage */}
          <div className="flex-1 overflow-auto p-4 sm:p-6 flex flex-col items-center">
            {isLoadingPdf ? (
              <div className="m-auto flex flex-col items-center justify-center gap-3 text-xs text-slate-600 bg-white/90 px-8 py-10 rounded-2xl shadow-sm border border-slate-200">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                <span className="font-bold">กำลังเปิดเอกสาร PDF...</span>
              </div>
            ) : pdfDoc ? (
              <InteractivePdfCanvas
                pdfDoc={pdfDoc}
                numPages={numPages}
                currentPage={currentPage}
                onPageChange={setCurrentPage}
                placements={placements}
                onPlacementsChange={setPlacements}
                selectedId={selectedId}
                onSelectId={setSelectedId}
                signatureDataUrl={signatureDataUrl}
                defaultInkColor={inkColor}
                zoomPercent={zoomPercent}
                onZoomChange={setZoomPercent}
                hideToolbar={true}
                baseWidthPx={820}
              />
            ) : (
              <div className="m-auto px-6 py-8 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                ไม่สามารถแสดงไฟล์ PDF ได้ กรุณาปิดแล้วลองใหม่อีกครั้ง
              </div>
            )}
          </div>
        </main>
      </div>

      {/* =====================================================================
          REAL PDF PREVIEW OVERLAY (Rendered by pdf-lib before committing!)
         ===================================================================== */}
      {previewBlobUrl && (
        <div className="fixed inset-0 z-30 bg-slate-900/95 flex flex-col overflow-hidden animate-in fade-in duration-150">
          <div className="min-h-14 px-3 sm:px-5 py-2 bg-slate-900 text-white border-b border-slate-700 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setPreviewBlobUrl(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>กลับไปขยับตำแหน่ง</span>
              </button>
              <div className="text-xs">
                <span className="font-black text-amber-300 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  <span>ตัวอย่างไฟล์ PDF จริงก่อนยืนยัน</span>
                </span>
                <p className="text-[11px] text-slate-300">
                  ยังไม่บันทึกทับไฟล์เดิมและยังไม่ส่งต่อ — ตรวจสอบความถูกต้องของลายเซ็นและข้อความก่อนกดยืนยัน
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={previewBlobUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 inline-flex items-center gap-1.5 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>เปิดในแท็บใหม่</span>
              </a>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmSign}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 shadow-sm inline-flex items-center gap-1.5 transition"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังบันทึกและส่งต่อ...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ยืนยันลงนามและส่งต่อทันที</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <PdfDocumentViewer
              key={previewBlobUrl}
              url={previewBlobUrl}
              title={documentTitle || "ตัวอย่างเอกสารฉบับลงนาม"}
              initialPage={currentPage}
              showBuiltInControls
            />
          </div>
        </div>
      )}
    </div>
  );
}
