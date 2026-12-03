"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

interface AutoRefreshListenerProps {
  /** Background polling interval in milliseconds when tab is visible and idle. Default: 20s */
  intervalMs?: number;
  /** Minimum gap between focus/visibility refreshes to avoid duplicate bursts. Default: 4s */
  minGapMs?: number;
}

/**
 * Lightweight Smart Auto-Refresh for Server Components & Sidebar Badges.
 * - Immediately refreshes when user returns to the tab/window (throttled).
 * - Polls gently every `intervalMs` while visible.
 * - Automatically pauses when a modal/dialog is open (`[role="dialog"]`),
 *   when the user is actively typing in an input/textarea/select, or when offline.
 */
export function AutoRefreshListener({
  intervalMs = 60_000,
  minGapMs = 10_000,
}: AutoRefreshListenerProps) {
  const router = useRouter();
  const lastRefreshRef = useRef<number>(Date.now());

  useEffect(() => {
    const canSafelyRefresh = (): boolean => {
      if (typeof document === "undefined" || typeof window === "undefined") return false;
      if (document.visibilityState !== "visible") return false;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
      // Pause while any modal, confirm dialog, or full-screen PDF signer is open
      if (document.querySelector('[role="dialog"]')) return false;
      // Pause while actively typing or editing a form control
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") {
        return false;
      }
      return true;
    };

    const triggerRefresh = (forceMinGap = minGapMs) => {
      const now = Date.now();
      if (now - lastRefreshRef.current < forceMinGap) return;
      if (!canSafelyRefresh()) return;
      lastRefreshRef.current = now;
      router.refresh();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        triggerRefresh(minGapMs);
      }
    };

    const handleFocus = () => {
      triggerRefresh(minGapMs);
    };

    const timer = window.setInterval(() => {
      triggerRefresh(intervalMs - 1_000);
    }, intervalMs);

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
    };
  }, [router, intervalMs, minGapMs]);

  return null;
}
