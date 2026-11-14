"use client";

import { useState, useTransition } from "react";
import { switchDemoUserAction } from "@/actions/authActions";
import {
  markNotificationReadAction,
  markAllNotificationsReadAction,
  deleteNotificationAction,
  clearAllNotificationsAction,
} from "@/actions/notificationActions";
import { User } from "@prisma/client";
import {
  UserCheck,
  GraduationCap,
  Bell,
  ExternalLink,
  Check,
  X,
  CheckCheck,
  Trash2,
} from "lucide-react";
import Link from "next/link";

interface HeaderProps {
  currentUser: any;
  demoUsers: User[];
  notifications?: any[];
}

export function Header({ currentUser, demoUsers, notifications = [] }: HeaderProps) {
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
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm shrink-0">
      <div className="flex items-center justify-between px-6 py-3">
        {/* Left: System Title */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-blue-500 flex items-center justify-center text-white shadow-md shadow-indigo-100">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-800 tracking-tight leading-snug">
              ระบบบริหารจัดการวิชาโครงการ
            </h1>
            <p className="text-xs text-slate-500">Student Project Management System</p>
          </div>
        </div>

        {/* Right: Switcher & Notifications */}
        <div className="flex items-center gap-3 sm:gap-4">
          {/* Demo Account Switcher Dropdown */}
          <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg text-xs">
            <UserCheck className="w-4 h-4 text-amber-700" />
            <span className="font-semibold text-amber-900 hidden sm:inline">สลับบทบาท:</span>
            <select
              value={currentUser?.id || ""}
              onChange={(e) => handleSwitchUser(e.target.value)}
              disabled={isPending}
              aria-label="สลับบทบาท"
              className="bg-transparent font-medium text-amber-950 focus:outline-none cursor-pointer pr-1"
            >
              {demoUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.role === "STUDENT"
                    ? "👨‍🎓"
                    : u.role === "ADVISOR"
                    ? "👨‍🏫"
                    : u.role === "INSTRUCTOR"
                    ? "👑"
                    : "⚙️"}{" "}
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </div>

          {/* Notification Bell */}
          <div className="relative">
            <button
              onClick={() => setShowNotifs(!showNotifs)}
              className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg relative transition"
              title="การแจ้งเตือน"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-black ring-2 ring-white animate-pulse">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 z-50 animate-in fade-in slide-in-from-top-2">
                {/* Header of popup */}
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 mb-2.5">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-slate-800">การแจ้งเตือน</h4>
                    {unreadCount > 0 ? (
                      <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                        {unreadCount} ใหม่
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400">อ่านครบแล้ว</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllAsRead}
                        disabled={isPending}
                        className="text-[10px] text-indigo-600 hover:text-indigo-800 font-semibold px-2 py-0.5 rounded hover:bg-indigo-50 transition flex items-center gap-1"
                        title="ทำเครื่องหมายว่าอ่านทั้งหมด"
                      >
                        <CheckCheck className="w-3 h-3" />
                        <span>อ่านทั้งหมด</span>
                      </button>
                    )}
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAll}
                        disabled={isPending}
                        className="text-[10px] text-slate-400 hover:text-rose-600 font-semibold px-2 py-0.5 rounded hover:bg-rose-50 transition flex items-center gap-1"
                        title="ลบการแจ้งเตือนทั้งหมด"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>ล้างทั้งหมด</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Notifications List */}
                {notifications.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-400">
                    <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2 opacity-50" />
                    <p>ไม่มีการแจ้งเตือนในขณะนี้</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                    {notifications.map((n) => {
                      const isUnread = !n.isRead;
                      return (
                        <div
                          key={n.id}
                          className={`p-3 rounded-xl border transition text-xs relative group ${
                            isUnread
                              ? "bg-indigo-50/40 border-indigo-200/80 shadow-2xs"
                              : "bg-slate-50/50 border-slate-100 text-slate-500"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              {isUnread && (
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" />
                              )}
                              <span
                                className={`font-bold truncate ${
                                  isUnread ? "text-slate-800" : "text-slate-600"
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
                                  className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-white transition"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteNotification(n.id)}
                                disabled={isPending}
                                title="ลบการแจ้งเตือนนี้"
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-white transition"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <p
                            className={`text-[11px] mt-1 leading-relaxed ${
                              isUnread ? "text-slate-600" : "text-slate-400"
                            }`}
                          >
                            {n.message}
                          </p>

                          {n.link && (
                            <Link
                              href={n.link}
                              onClick={() => {
                                if (isUnread) handleMarkAsRead(n.id);
                                setShowNotifs(false);
                              }}
                              className="text-[10px] text-indigo-600 font-bold hover:underline inline-flex items-center gap-1 mt-2"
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
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
