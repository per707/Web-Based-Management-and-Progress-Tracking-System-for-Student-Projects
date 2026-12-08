"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { TaskStatusInfo } from "@/lib/workflow";

interface DashboardShellProps {
  currentUser: any;
  demoUsers: any[];
  notifications: any[];
  userRole: string;
  group: any;
  taskCategories: any[];
  taskStatuses: Record<string, TaskStatusInfo>;
  reviewCounts: {
    tier1Pending: number;
    tier2Pending: number;
  };
  badgeCounts: {
    tier1Pending?: number;
    tier2Pending?: number;
    advisorRequestsPending?: number;
    expertInvitesPending?: number;
    instructorDefensePending?: number;
    deptHeadPending?: number;
    assignmentsPending?: number;
    chaptersSummary?: {
      approved: number;
      total: number;
      needsRevision: number;
    };
    tk2Summary?: {
      approved: number;
      total: number;
      needsRevision: number;
    };
  };
  children: React.ReactNode;
}

function isInsideHorizontalScrollOrForm(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  let el = target as HTMLElement | null;
  while (el && el !== boundary) {
    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "OPTION") {
      return true;
    }
    if (el.scrollWidth > el.clientWidth + 4) {
      const style = window.getComputedStyle(el);
      if (style.overflowX === "auto" || style.overflowX === "scroll") {
        return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

function isInteractiveElement(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  let el = target as HTMLElement | null;
  while (el && el !== boundary) {
    const tag = el.tagName;
    if (tag === "A" || tag === "BUTTON" || el.getAttribute("role") === "button") {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function DashboardShell({
  currentUser,
  demoUsers,
  notifications,
  userRole,
  group,
  taskCategories,
  taskStatuses,
  reviewCounts,
  badgeCounts,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isDraggingMobile, setIsDraggingMobile] = useState(false);
  const [isAnimatingClose, setIsAnimatingClose] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);

  const shellRef = useRef<HTMLDivElement>(null);
  const mobileDrawerOpenRef = useRef(false);
  const hasPushedDrawerStateRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const navTimeoutRef = useRef<number | null>(null);

  const gestureRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    baseProgress: number;
    screenWidth: number;
    lastP: number;
    startedOnInteractive: boolean;
    locked: "horizontal" | "vertical" | null;
  } | null>(null);

  useEffect(() => {
    mobileDrawerOpenRef.current = mobileDrawerOpen;
  }, [mobileDrawerOpen]);

  const applyDrawerProgress = useCallback((progress: number) => {
    if (!shellRef.current) return;
    shellRef.current.style.setProperty("--drawer-p", progress.toFixed(4));
  }, []);

  const triggerCloseAnimation = useCallback(() => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    setIsAnimatingClose(true);
    closeTimerRef.current = window.setTimeout(() => {
      setIsAnimatingClose(false);
      closeTimerRef.current = null;
    }, 320);
  }, []);

  // Sync CSS progress variable when open/closed state changes
  useEffect(() => {
    if (isDraggingMobile) return;
    if (mobileDrawerOpen) {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setIsAnimatingClose(false);
      applyDrawerProgress(1);
    } else {
      applyDrawerProgress(0);
    }
  }, [mobileDrawerOpen, isDraggingMobile, applyDrawerProgress]);

  const openMobileDrawer = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      window.innerWidth < 768 &&
      !hasPushedDrawerStateRef.current
    ) {
      window.history.pushState(
        { ...(window.history.state || {}), __mobileDrawerOpen: true },
        ""
      );
      hasPushedDrawerStateRef.current = true;
    }
    setMobileDrawerOpen(true);
  }, []);

  const closeMobileDrawer = useCallback(() => {
    triggerCloseAnimation();
    setMobileDrawerOpen(false);
    if (hasPushedDrawerStateRef.current) {
      hasPushedDrawerStateRef.current = false;
      window.history.back();
    }
  }, [triggerCloseAnimation]);

  const handleNavigateMobile = useCallback(
    (targetHref?: string) => {
      if (targetHref && targetHref !== pathname) {
        if (navTimeoutRef.current) window.clearTimeout(navTimeoutRef.current);
        setIsNavigating(true);
        navTimeoutRef.current = window.setTimeout(() => {
          setIsNavigating(false);
          navTimeoutRef.current = null;
        }, 8000);
      }
      hasPushedDrawerStateRef.current = false;
      setIsAnimatingClose(false);
      setMobileDrawerOpen(false);
      applyDrawerProgress(0);
    },
    [applyDrawerProgress, pathname]
  );

  // Close mobile drawer when hardware/browser Back button is pressed
  useEffect(() => {
    const onPopState = () => {
      if (mobileDrawerOpenRef.current) {
        hasPushedDrawerStateRef.current = false;
        triggerCloseAnimation();
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [triggerCloseAnimation]);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      if (navTimeoutRef.current) window.clearTimeout(navTimeoutRef.current);
    };
  }, []);

  // Ensure drawer closes cleanly on route change without extra history.back()
  useEffect(() => {
    if (navTimeoutRef.current) {
      window.clearTimeout(navTimeoutRef.current);
      navTimeoutRef.current = null;
    }
    setIsNavigating(false);
    hasPushedDrawerStateRef.current = false;
    setIsAnimatingClose(false);
    setMobileDrawerOpen(false);
    applyDrawerProgress(0);
  }, [pathname, applyDrawerProgress]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (typeof window === "undefined" || window.innerWidth >= 768 || e.touches.length !== 1) {
      gestureRef.current = null;
      return;
    }
    const touch = e.touches[0];
    // Avoid hijacking OS edge-back zone (0..22px) or horizontal scrollers/inputs when closed
    if (!mobileDrawerOpen) {
      if (touch.clientX < 22) {
        gestureRef.current = null;
        return;
      }
      if (isInsideHorizontalScrollOrForm(e.target, shellRef.current)) {
        gestureRef.current = null;
        return;
      }
    }

    const screenWidth = Math.max(window.innerWidth, 320);
    const baseProgress = mobileDrawerOpen ? 1 : 0;

    gestureRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      baseProgress,
      screenWidth,
      lastP: baseProgress,
      startedOnInteractive: isInteractiveElement(e.target, shellRef.current),
      locked: null,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - g.startX;
    const dy = touch.clientY - g.startY;

    if (g.locked === "vertical") return;

    if (g.locked === null) {
      const horizThreshold = g.startedOnInteractive ? 36 : 24;
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.1) {
        g.locked = "vertical";
        return;
      }
      if (Math.abs(dx) > horizThreshold && Math.abs(dx) > Math.abs(dy) * 1.4) {
        // Closed: swipe right reveals menu behind; Open: swipe left slides main view back over menu
        if ((!mobileDrawerOpen && dx > 0) || (mobileDrawerOpen && dx < 0)) {
          g.locked = "horizontal";
          setIsDraggingMobile(true);
        } else {
          g.locked = "vertical";
          return;
        }
      } else {
        return;
      }
    }

    const nextP = Math.max(0, Math.min(1, g.baseProgress + dx / g.screenWidth));
    g.lastP = nextP;
    applyDrawerProgress(nextP);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g || g.locked !== "horizontal") return;

    const dt = Math.max(1, Date.now() - g.startTime);
    const endTouchX = e.changedTouches[0]?.clientX ?? g.startX;
    const totalDx = endTouchX - g.startX;
    const vx = totalDx / dt; // px per ms

    setIsDraggingMobile(false);

    const shouldOpen = !mobileDrawerOpen
      ? g.lastP > 0.25 || vx > 0.3
      : !(g.lastP < 0.75 || vx < -0.3);

    if (shouldOpen === mobileDrawerOpen) {
      // Snap smoothly back to current state
      if (!mobileDrawerOpen) triggerCloseAnimation();
      applyDrawerProgress(mobileDrawerOpen ? 1 : 0);
    } else if (shouldOpen) {
      openMobileDrawer();
    } else {
      closeMobileDrawer();
    }
  };

  const drawerVisible = mobileDrawerOpen || isDraggingMobile || isAnimatingClose;

  return (
    <div
      ref={shellRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="h-screen flex bg-canvas overflow-hidden relative touch-pan-y md:touch-auto"
    >
      {/* Mobile: Full-screen Menu sits BEHIND Main Content Pane (z-20) */}
      <Sidebar
        currentUser={currentUser}
        userRole={userRole}
        group={group}
        taskCategories={taskCategories}
        taskStatuses={taskStatuses}
        reviewCounts={reviewCounts}
        badgeCounts={badgeCounts}
        mobileOpen={mobileDrawerOpen}
        mobileDrawerVisible={drawerVisible}
        isDraggingMobile={isDraggingMobile}
        onCloseMobile={closeMobileDrawer}
        onNavigateMobile={handleNavigateMobile}
      />

      {/* Front Main Content Pane (z-30 on Mobile): slides off to the right to reveal menu, slides back OVER menu to close */}
      <div
        style={{
          transform: drawerVisible ? "translateX(calc(var(--drawer-p, 0) * 100%))" : undefined,
        }}
        className={`relative z-30 md:z-auto flex-1 min-w-0 min-h-0 flex flex-col bg-surface md:my-2.5 md:mr-2.5 md:rounded-3xl md:border md:border-hairline/80 md:shadow-[0_1px_3px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.03)] overflow-hidden md:!transform-none ${
          drawerVisible ? "max-md:shadow-[-12px_0_32px_rgba(15,23,42,0.16)]" : ""
        } ${
          isDraggingMobile
            ? ""
            : "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        }`}
      >
        <Header
          currentUser={currentUser}
          demoUsers={demoUsers}
          notifications={notifications}
          onOpenMobileMenu={openMobileDrawer}
        />

        {isNavigating && (
          <div
            role="progressbar"
            aria-label="กำลังโหลดหน้า"
            className="h-0.5 w-full bg-primary/15 overflow-hidden shrink-0"
          >
            <div className="h-full w-2/3 bg-primary animate-pulse rounded-r-full" />
          </div>
        )}

        <main className="flex-1 min-h-0 overflow-y-auto px-4 pb-8 pt-4 sm:pt-5 sm:px-6 md:px-8 overflow-x-hidden">
          {children}
        </main>

        {/* Subtle dim over Main Pane only during partial drag */}
        {drawerVisible && (
          <div
            style={{ opacity: "calc(var(--drawer-p, 0) * 0.18)" }}
            aria-hidden="true"
            className="md:hidden absolute inset-0 bg-black pointer-events-none z-40"
          />
        )}
      </div>
    </div>
  );
}
