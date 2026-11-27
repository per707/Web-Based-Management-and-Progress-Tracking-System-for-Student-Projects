"use client";

import { type ChangeEvent, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";

interface Time24PickerProps {
  value: string; // "HH:mm"
  onChange: (value: string) => void;
  disabled?: boolean;
}

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
const QUICK_PRESETS = ["09:00", "10:00", "13:00", "14:00", "15:00", "16:00"];

function parseTimeParts(val: string): { hh: string; mm: string } {
  const match = /^(\d{1,2}):(\d{1,2})$/.exec((val || "").trim());
  if (!match) return { hh: "13", mm: "00" };
  const hNum = Math.min(23, Math.max(0, parseInt(match[1], 10) || 0));
  const mNum = Math.min(59, Math.max(0, parseInt(match[2], 10) || 0));
  return {
    hh: String(hNum).padStart(2, "0"),
    mm: String(mNum).padStart(2, "0"),
  };
}

function extractDigits(raw: string, selectionStart: number | null): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 3 && selectionStart === raw.length) {
    return digits.slice(-1);
  }
  return digits.slice(0, 2);
}

export function Time24Picker({ value, onChange, disabled = false }: Time24PickerProps) {
  const { hh, mm } = parseTimeParts(value);
  const [hourDraft, setHourDraft] = useState<string>(hh);
  const [minDraft, setMinDraft] = useState<string>(mm);
  const [open, setOpen] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const hourInputRef = useRef<HTMLInputElement | null>(null);
  const minInputRef = useRef<HTMLInputElement | null>(null);
  const hourJustFocusedRef = useRef<boolean>(false);
  const minJustFocusedRef = useRef<boolean>(false);
  const hourListRef = useRef<HTMLDivElement | null>(null);
  const minListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const parsed = parseTimeParts(value);
    if (document.activeElement !== hourInputRef.current) {
      setHourDraft(parsed.hh);
    }
    if (document.activeElement !== minInputRef.current) {
      setMinDraft(parsed.mm);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);

    // Scroll active hour/minute smoothly into center of each column
    requestAnimationFrame(() => {
      hourListRef.current
        ?.querySelector<HTMLElement>('[data-selected="true"]')
        ?.scrollIntoView({ block: "center" });
      minListRef.current
        ?.querySelector<HTMLElement>('[data-selected="true"]')
        ?.scrollIntoView({ block: "center" });
    });

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const commitTime = (nextH: number, nextM: number) => {
    const clampedH = Math.min(23, Math.max(0, Number.isNaN(nextH) ? 0 : nextH));
    const clampedM = Math.min(59, Math.max(0, Number.isNaN(nextM) ? 0 : nextM));
    const hStr = String(clampedH).padStart(2, "0");
    const mStr = String(clampedM).padStart(2, "0");
    setHourDraft(hStr);
    setMinDraft(mStr);
    onChange(`${hStr}:${mStr}`);
  };

  const getSafeHour = () => {
    const digits = (hourInputRef.current?.value ?? hourDraft).replace(/\D/g, "");
    if (!digits) return parseInt(hh, 10) || 0;
    return Math.min(23, Math.max(0, parseInt(digits, 10) || 0));
  };

  const getSafeMinute = () => {
    const digits = (minInputRef.current?.value ?? minDraft).replace(/\D/g, "");
    if (!digits) return parseInt(mm, 10) || 0;
    return Math.min(59, Math.max(0, parseInt(digits, 10) || 0));
  };

  const handleHourChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw.includes(":")) {
      const match = /^(\d{1,2}):(\d{1,2})$/.exec(raw.trim());
      if (match) {
        commitTime(parseInt(match[1], 10), parseInt(match[2], 10));
        return;
      }
    }

    const digits = extractDigits(raw, e.target.selectionStart);
    setHourDraft(digits);
    if (digits.length === 2) {
      const hNum = Math.min(23, Math.max(0, parseInt(digits, 10) || 0));
      commitTime(hNum, getSafeMinute());
      requestAnimationFrame(() => {
        minInputRef.current?.focus();
        minInputRef.current?.select();
      });
    }
  };

  const handleMinChange = (e: ChangeEvent<HTMLInputElement>) => {
    const digits = extractDigits(e.target.value, e.target.selectionStart);
    setMinDraft(digits);
    if (digits.length === 2) {
      const mNum = Math.min(59, Math.max(0, parseInt(digits, 10) || 0));
      commitTime(getSafeHour(), mNum);
    }
  };

  const handleHourBlur = (e: FocusEvent<HTMLInputElement>) => {
    hourJustFocusedRef.current = false;
    const digits = e.currentTarget.value.replace(/\D/g, "");
    if (!digits) {
      setHourDraft(hh);
      return;
    }
    const clampedH = Math.min(23, Math.max(0, parseInt(digits, 10) || 0));
    const hStr = String(clampedH).padStart(2, "0");
    setHourDraft(hStr);
    if (hStr !== hh) {
      commitTime(clampedH, getSafeMinute());
    }
  };

  const handleMinBlur = (e: FocusEvent<HTMLInputElement>) => {
    minJustFocusedRef.current = false;
    const digits = e.currentTarget.value.replace(/\D/g, "");
    if (!digits) {
      setMinDraft(mm);
      return;
    }
    const clampedM = Math.min(59, Math.max(0, parseInt(digits, 10) || 0));
    const mStr = String(clampedM).padStart(2, "0");
    setMinDraft(mStr);
    if (mStr !== mm) {
      commitTime(getSafeHour(), clampedM);
    }
  };

  const handleHourKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const delta = e.key === "ArrowUp" ? 1 : -1;
      const nextH = (getSafeHour() + delta + 24) % 24;
      commitTime(nextH, getSafeMinute());
      requestAnimationFrame(() => hourInputRef.current?.select());
      return;
    }
    if (e.key === ":" || e.key === "Enter") {
      e.preventDefault();
      const digits = e.currentTarget.value.replace(/\D/g, "");
      if (digits) {
        const clampedH = Math.min(23, Math.max(0, parseInt(digits, 10) || 0));
        commitTime(clampedH, getSafeMinute());
      } else {
        setHourDraft(hh);
      }
      requestAnimationFrame(() => {
        minInputRef.current?.focus();
        minInputRef.current?.select();
      });
      return;
    }
    if (
      e.key === "ArrowRight" &&
      e.currentTarget.selectionStart === e.currentTarget.value.length &&
      e.currentTarget.selectionEnd === e.currentTarget.value.length
    ) {
      e.preventDefault();
      requestAnimationFrame(() => {
        minInputRef.current?.focus();
        minInputRef.current?.select();
      });
    }
  };

  const handleMinKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const delta = e.key === "ArrowUp" ? 1 : -1;
      const nextM = (getSafeMinute() + delta + 60) % 60;
      commitTime(getSafeHour(), nextM);
      requestAnimationFrame(() => minInputRef.current?.select());
      return;
    }
    if (
      (e.key === "Backspace" && e.currentTarget.value === "") ||
      (e.key === "ArrowLeft" &&
        e.currentTarget.selectionStart === 0 &&
        e.currentTarget.selectionEnd === 0)
    ) {
      e.preventDefault();
      requestAnimationFrame(() => {
        hourInputRef.current?.focus();
        hourInputRef.current?.select();
      });
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div
        className={`flex items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 transition focus-within:ring-2 focus-within:ring-indigo-500/25 focus-within:border-indigo-500 ${
          disabled ? "opacity-60 pointer-events-none" : ""
        }`}
      >
        <div className="flex items-center gap-1 font-mono text-sm font-bold text-slate-900">
          <input
            ref={hourInputRef}
            type="text"
            inputMode="numeric"
            disabled={disabled}
            aria-label="ชั่วโมง (00-23)"
            value={hourDraft}
            onFocus={(e) => {
              hourJustFocusedRef.current = true;
              e.currentTarget.select();
            }}
            onMouseUp={(e) => {
              if (hourJustFocusedRef.current) {
                e.preventDefault();
                hourJustFocusedRef.current = false;
              }
            }}
            onChange={handleHourChange}
            onKeyDown={handleHourKeyDown}
            onBlur={handleHourBlur}
            className="w-8 rounded-lg py-1 text-center bg-slate-50 focus:bg-indigo-50 focus:outline-none"
          />
          <span className="text-slate-400 select-none">:</span>
          <input
            ref={minInputRef}
            type="text"
            inputMode="numeric"
            disabled={disabled}
            aria-label="นาที (00-59)"
            value={minDraft}
            onFocus={(e) => {
              minJustFocusedRef.current = true;
              e.currentTarget.select();
            }}
            onMouseUp={(e) => {
              if (minJustFocusedRef.current) {
                e.preventDefault();
                minJustFocusedRef.current = false;
              }
            }}
            onChange={handleMinChange}
            onKeyDown={handleMinKeyDown}
            onBlur={handleMinBlur}
            className="w-8 rounded-lg py-1 text-center bg-slate-50 focus:bg-indigo-50 focus:outline-none"
          />
          <span className="text-xs font-sans font-semibold text-slate-500 ml-1 select-none">น.</span>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          aria-label="เปิดตารางเลือกเวลา 24 ชั่วโมง"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 text-[11px] font-sans font-bold transition shrink-0"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>เลือกเวลา</span>
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 sm:right-auto sm:w-72 top-full mt-2 z-40 rounded-2xl border border-slate-200 bg-white shadow-xl p-3 space-y-3 animate-in fade-in zoom-in-95 duration-150">
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              เวลาที่นิยมเลือก
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PRESETS.map((preset) => {
                const isSelected = `${hh}:${mm}` === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      const [ph, pm] = preset.split(":");
                      commitTime(parseInt(ph, 10), parseInt(pm, 10));
                    }}
                    className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold border transition ${
                      isSelected
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
            <div>
              <span className="text-[11px] font-bold text-slate-500 text-center block mb-1.5">
                ชั่วโมง (00–23)
              </span>
              <div
                ref={hourListRef}
                className="max-h-44 overflow-y-auto space-y-1 pr-1 rounded-xl bg-slate-50/70 p-1"
              >
                {HOURS_24.map((hOption) => {
                  const active = hOption === hh;
                  return (
                    <button
                      key={hOption}
                      type="button"
                      data-selected={active ? "true" : "false"}
                      onClick={() => commitTime(parseInt(hOption, 10), parseInt(mm, 10))}
                      className={`w-full py-1.5 rounded-lg font-mono text-xs transition ${
                        active
                          ? "bg-indigo-600 text-white font-bold shadow-2xs"
                          : "text-slate-700 hover:bg-white font-medium"
                      }`}
                    >
                      {hOption}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-500 text-center block mb-1.5">
                นาที (00–59)
              </span>
              <div
                ref={minListRef}
                className="max-h-44 overflow-y-auto space-y-1 pr-1 rounded-xl bg-slate-50/70 p-1"
              >
                {MINUTES_60.map((mOption) => {
                  const active = mOption === mm;
                  const isQuarter = ["00", "15", "30", "45"].includes(mOption);
                  return (
                    <button
                      key={mOption}
                      type="button"
                      data-selected={active ? "true" : "false"}
                      onClick={() => commitTime(parseInt(hh, 10), parseInt(mOption, 10))}
                      className={`w-full py-1.5 rounded-lg font-mono text-xs transition ${
                        active
                          ? "bg-indigo-600 text-white font-bold shadow-2xs"
                          : isQuarter
                          ? "text-slate-900 font-semibold hover:bg-white"
                          : "text-slate-500 hover:bg-white"
                      }`}
                    >
                      {mOption}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-600">
              เวลาที่เลือก: <strong className="font-mono text-indigo-700">{hh}:{mm} น.</strong>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
            >
              ตกลง
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
