"use client";

import { useState, useTransition } from "react";
import { switchDemoUserAction } from "@/actions/authActions";
import {
  markNotificationReadAction,
  markAllNotificationsReadAction,
  deleteNotificationAction,
  clearAllNotificationsAction,
} from "@/actions/notificationActions";
import {
  UserCheck,
  Bell,
  ExternalLink,
  Check,
  X,
  CheckCheck,
  Trash2,
  Menu,
} from "lucide-react";
import Link from "next/link";

interface DemoUserOption {
  id: string;
  name: string;
  role: string;
  username: string;
  isDepartmentHead?: boolean;
  isAdmin?: boolean;
  programLevel?: string | null;
  majorCode?: string | null;
  instructedTracks?: Array<{ code: string; level: string; majorName: string }>;
}

interface HeaderProps {
  currentUser: any;
  demoUsers: DemoUserOption[];
  notifications?: any[];
  onOpenMobileMenu?: () => void;
}

function formatDemoUserLabel(u: DemoUserOption): string {
  const icon =
    u.role === "STUDENT"
      ? "👨‍🎓"
      : u.role === "ADVISOR"
      ? "👨‍🏫"
      : u.role === "INSTRUCTOR"
      ? "👑"
      : "⚙️";

  const tags: string[] = [];
  if (u.role === "STUDENT") {
    const levelLabel = u.programLevel === "PVC" ? "ปวช." : u.programLevel === "PVS" ? "ปวส." : "";
    const majorShort =
      u.majorCode === "PVS_PROG"
        ? "โปรแกรมเมอร์"
        : u.majorCode === "PVS_NET"
        ? "เครือข่าย"
        : u.majorCode === "PVS_GAME"
        ? "เกมฯ"
        : u.majorCode === "PVS_TECH"
        ? "เทคโนคอมฯ"
        : "";
    if (levelLabel || majorShort) {
      tags.push([levelLabel, majorShort].filter(Boolean).join(" "));
    } else {
      tags.push("STUDENT");
    }
  } else if (u.role === "INSTRUCTOR") {
    const trackLabel = u.instructedTracks?.length
      ? u.instructedTracks
          .map((t) => `${t.level === "PVC" ? "ปวช." : "ปวส."} ${t.majorName}`)
          .join(", ")
      : "ประจำวิชา";
    tags.push(trackLabel);
    if (u.isDepartmentHead) tags.push("หัวหน้าแผนก");
  } else if (u.role === "ADVISOR") {
    tags.push("ที่ปรึกษา/ผู้เชี่ยวชาญ");
    if (u.isDepartmentHead) tags.push("หัวหน้าแผนก");
  } else {
    tags.push("ADMIN");
  }

  return `${icon} ${u.name} (${tags.join(" • ")})`;
}

export function Header({
  currentUser,
  demoUsers,
  notifications = [],
  onOpenMobileMenu,
}: HeaderProps) {
  const [isPending, startTransition] = useTransition();
  const [showNotifs, setShowNotifs] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleSwitchUser = (userId: string) => {
    startTransition(async () => {
      await switchDemoUserAction(userId);
    });
  };

  const handleMarkAsRead = (notificationId: string) => {
    startTransition(async () => {
      await markNotificationReadAction(notificationId);
    });
  };

  const handleMarkAllAsRead = () => {
    startTransition(async () => {
      await markAllNotificationsReadAction();
    });
  };

  const handleDeleteNotification = (notificationId: string) => {
    startTransition(async () => {
      await deleteNotificationAction(notificationId);
    });
  };

  const handleClearAll = () => {
    startTransition(async () => {
      await clearAllNotificationsAction();
    });
  };

  return (
    <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-hairline/70 shrink-0">
      <div className="flex items-center justify-between gap-2 px-3 sm:px-6 md:px-8 py-2.5 sm:py-3.5">
        {/* Left: Mobile Drawer Trigger + Quiet System Title */}
        <div className="flex items-center gap-2 min-w-0">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="เปิดเมนูนำทาง"
              title="เปิดเมนูนำทาง"
              className="md:hidden w-11 h-11 -ml-1.5 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-tonal active:scale-[0.97] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>
          )}

          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-semibold text-ink tracking-tight leading-snug truncate">
              ระบบบริหารจัดการวิชาโครงการ
            </h1>
            <p className="text-[11px] text-ink-muted hidden sm:block truncate">
              Student Project Management System
            </p>
          </div>
        </div>

        {/* Right: Quiet Tonal Switcher & Notification Bell */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Demo Account Switcher Pill */}
          {demoUsers.length > 0 && (
            <div className="flex items-center gap-1.5 bg-canvas hover:bg-surface-tonal transition px-3 py-1.5 rounded-full text-xs max-w-[170px] sm:max-w-[260px]">
              <UserCheck className="w-3.5 h-3.5 text-primary shrink-0" strokeWidth={1.75} />
              <span className="font-medium text-ink-muted hidden lg:inline shrink-0">
                บทบาท:
              </span>
              <select
                value={currentUser?.username || ""}
                onChange={(e) => handleSwitchUser(e.target.value)}
                disabled={isPending}
                aria-label="สลับบทบาท"
                className="bg-transparent font-medium text-ink focus:outline-none cursor-pointer pr-1 truncate min-w-0"
              >
                {demoUsers.map((u) => (
                  <option key={u.username} value={u.username}>
                    {formatDemoUserLabel(u)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Notification Bell (Students only — Teachers use live menu badges) */}
          {currentUser?.role === "STUDENT" && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifs(!showNotifs)}
              className="w-10 h-10 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-ink-secondary hover:text-primary hover:bg-surface-tonal relative transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              title="การแจ้งเตือน"
              aria-label="เปิดการแจ้งเตือน"
            >
              <Bell className="w-[18px] h-[18px]" strokeWidth={1.75} />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-surface">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifs && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowNotifs(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-surface border border-hairline rounded-3xl shadow-xl p-4 z-50 animate-in fade-in slide-in-from-top-2">
                  {/* Header of popup */}
                  <div className="flex items-center justify-between pb-3 border-b border-hairline mb-3">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-semibold text-ink">การแจ้งเตือน</h4>
                      {unreadCount > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-semibold">
                          {unreadCount} ใหม่
                        </span>
                      ) : (
                        <span className="text-[11px] text-ink-muted font-medium">อ่านครบแล้ว</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllAsRead}
                          disabled={isPending}
                          className="text-[11px] text-primary hover:bg-primary-container/50 font-medium px-2.5 py-1 rounded-full transition flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          title="ทำเครื่องหมายว่าอ่านทั้งหมด"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>อ่านทั้งหมด</span>
                        </button>
                      )}
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearAll}
                          disabled={isPending}
                          className="text-[11px] text-ink-muted hover:text-status-danger-fg hover:bg-status-danger-bg font-medium px-2.5 py-1 rounded-full transition flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          title="ลบการแจ้งเตือนทั้งหมด"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ล้าง</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Notifications List */}
                  {notifications.length === 0 ? (
                    <div className="text-center py-8 text-xs text-ink-muted">
                      <Bell className="w-8 h-8 text-ink-muted/40 mx-auto mb-2" strokeWidth={1.5} />
                      <p>ไม่มีการแจ้งเตือนในขณะนี้</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                      {notifications.map((n) => {
                        const isUnread = !n.isRead;
                        return (
                          <div
                            key={n.id}
                            className={`p-3 rounded-2xl transition text-xs relative group ${
                              isUnread
                                ? "bg-status-info-bg/70 text-ink"
                                : "bg-canvas/70 text-ink-secondary"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {isUnread && (
                                  <span className="w-2 h-2 rounded-full bg-status-info-dot shrink-0" />
                                )}
                                <span
                                  className={`font-semibold truncate ${
                                    isUnread ? "text-ink" : "text-ink-secondary"
                                  }`}
                                >
                                  {n.title}
                                </span>
                              </div>

                              {/* Actions on Item: Mark Read & Dismiss */}
                              <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100 transition">
                                {isUnread && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkAsRead(n.id)}
                                    disabled={isPending}
                                    title="ทำเครื่องหมายว่าอ่านแล้ว"
                                    aria-label="ทำเครื่องหมายว่าอ่านแล้ว"
                                    className="p-1.5 rounded-full text-ink-muted hover:text-primary hover:bg-surface transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteNotification(n.id)}
                                  disabled={isPending}
                                  title="ลบการแจ้งเตือนนี้"
                                  aria-label="ลบการแจ้งเตือนนี้"
                                  className="p-1.5 rounded-full text-ink-muted hover:text-status-danger-fg hover:bg-surface transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <p className="text-[11px] mt-1 leading-relaxed text-ink-secondary">
                              {n.message}
                            </p>

                            {n.link && (
                              <Link
                                href={n.link}
                                onClick={() => {
                                  if (isUnread) handleMarkAsRead(n.id);
                                  setShowNotifs(false);
                                }}
                                className="text-[11px] text-primary font-semibold hover:underline inline-flex items-center gap-1 mt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                              >
                                ดูรายละเอียด <ExternalLink className="w-3 h-3" />
                              </Link>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
          )}
        </div>
      </div>
      {/* Subtle bottom fade gradient like Google mobile header */}
      <div className="h-px bg-hairline/50" />
    </header>
  );
}
