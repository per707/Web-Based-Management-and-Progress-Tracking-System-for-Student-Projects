"use client";

import React, { useEffect, useRef, useState } from "react";

interface OtpSixDigitInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  autoFocus?: boolean;
}

const OTP_LENGTH = 6;

function buildEmptySlots(value: string): string[] {
  return Array.from({ length: OTP_LENGTH }, (_, i) => value[i] || "");
}

export function OtpSixDigitInput({
  value,
  onChange,
  disabled = false,
  hasError = false,
  autoFocus = false,
}: OtpSixDigitInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [slots, setSlots] = useState<string[]>(() => buildEmptySlots(value));

  useEffect(() => {
    setSlots((prev) => (prev.join("") === value ? prev : buildEmptySlots(value)));
  }, [value]);

  useEffect(() => {
    if (!autoFocus) return;
    const timer = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [autoFocus]);

  const updateSlots = (next: string[]) => {
    setSlots(next);
    onChange(next.join(""));
  };

  const setDigitAt = (index: number, char: string) => {
    const next = [...slots];
    next[index] = char;
    updateSlots(next);
  };

  const handleChange = (
    index: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const rawDigits = e.target.value.replace(/\D/g, "");
    if (!rawDigits) {
      setDigitAt(index, "");
      return;
    }

    // Handle single-digit typing
    if (rawDigits.length === 1) {
      setDigitAt(index, rawDigits);
      if (index < OTP_LENGTH - 1) {
        inputRefs.current[index + 1]?.focus();
        inputRefs.current[index + 1]?.select();
      }
      return;
    }

    // Handle multi-digit autofill (iOS/Android SMS/Email OTP autofill)
    const clipped = rawDigits.slice(0, OTP_LENGTH);
    if (clipped.length === OTP_LENGTH && index === 0) {
      updateSlots(clipped.split(""));
      inputRefs.current[OTP_LENGTH - 1]?.focus();
      return;
    }

    // When editing a box that already contained a digit (e.g. typing "9" over "2" yields "29"),
    // prefer the newly added character if it's length 2 and box already had a digit.
    if (rawDigits.length === 2 && slots[index]) {
      const replacement = rawDigits[0] === slots[index] ? rawDigits[1] : rawDigits[0];
      setDigitAt(index, replacement);
      if (index < OTP_LENGTH - 1) {
        inputRefs.current[index + 1]?.focus();
        inputRefs.current[index + 1]?.select();
      }
      return;
    }

    const next = [...slots];
    let lastFilled = index;
    for (let offset = 0; offset < clipped.length && index + offset < OTP_LENGTH; offset += 1) {
      next[index + offset] = clipped[offset];
      lastFilled = index + offset;
    }
    updateSlots(next);
    const focusIdx = Math.min(OTP_LENGTH - 1, lastFilled + 1);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === "Backspace") {
      if (slots[index]) {
        e.preventDefault();
        setDigitAt(index, "");
      } else if (index > 0) {
        e.preventDefault();
        const prev = [...slots];
        prev[index - 1] = "";
        updateSlots(prev);
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (
    index: number,
    e: React.ClipboardEvent<HTMLInputElement>
  ) => {
    const pastedDigits = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);
    if (!pastedDigits) return;
    e.preventDefault();

    if (pastedDigits.length >= OTP_LENGTH) {
      const full = pastedDigits.slice(0, OTP_LENGTH).split("");
      updateSlots(full);
      inputRefs.current[OTP_LENGTH - 1]?.focus();
      return;
    }

    const next = [...slots];
    let lastFilled = index;
    for (let offset = 0; offset < pastedDigits.length && index + offset < OTP_LENGTH; offset += 1) {
      next[index + offset] = pastedDigits[offset];
      lastFilled = index + offset;
    }
    updateSlots(next);
    const focusIdx = Math.min(OTP_LENGTH - 1, lastFilled + 1);
    inputRefs.current[focusIdx]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
      {slots.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputRefs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={OTP_LENGTH}
          disabled={disabled}
          autoComplete={idx === 0 ? "one-time-code" : "off"}
          aria-label={`รหัส OTP หลักที่ ${idx + 1}`}
          value={digit}
          onChange={(e) => handleChange(idx, e)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={(e) => handlePaste(idx, e)}
          onFocus={(e) => e.currentTarget.select()}
          className={`w-full h-12 sm:h-13 rounded-2xl border bg-surface text-center font-mono text-lg sm:text-xl font-bold text-ink transition focus:outline-none focus:ring-2 ${
            hasError
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
              : digit
              ? "border-primary/70 bg-primary-container/35 focus:border-primary focus:ring-primary/20"
              : "border-hairline focus:border-primary focus:ring-primary/20"
          } disabled:opacity-55`}
        />
      ))}
    </div>
  );
}
