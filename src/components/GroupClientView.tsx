"use client";

import { useState, useTransition } from "react";
import {
  createProjectGroupAction,
  inviteMemberAction,
  respondInvitationAction,
  requestAdvisorAction,
  cancelAdvisorRequestAction,
  advisorRespondAction,
  updateProjectGroupAction,
  leaveGroupAction,
  removeMemberAction,
  cancelInvitationAction,
  disbandProjectGroupAction,
} from "@/actions/groupAndDefenseActions";
import {
  Users,
  UserPlus,
  Lock,
  CheckCircle,
  AlertCircle,
  Clock,
  Sparkles,
  FileText,
  UserCheck,
  Send,
  XCircle,
  Info,
  Edit3,
  Trash2,
  LogOut,
} from "lucide-react";

interface GroupClientViewProps {
  user: any;
  group: any;
  advisors: any[];
  pendingInvitations: any[];
}

export function GroupClientView({
  user,
  group,
  advisors,
  pendingInvitations,
}: GroupClientViewProps) {
  const [isPending, startTransition] = useTransition();
  const [inviteCode, setInviteCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Edit Title State
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  // Advisor Directory Modal State
  const [isAdvisorModalOpen, setIsAdvisorModalOpen] = useState(false);
  const [advisorSearch, setAdvisorSearch] = useState("");
  const [selectedExpertiseTag, setSelectedExpertiseTag] = useState<string>("ALL");

  // For advisor: handle accepting / declining
  const handleAdvisorResponse = (groupId: string, accept: boolean) => {
    startTransition(async () => {
      const res = await advisorRespondAction(groupId, accept);
      if (res?.error) setErrorMsg(res.error);
      else
        setSuccessMsg(
          accept
            ? "ยอมรับเป็นที่ปรึกษาเรียบร้อยแล้ว (กลุ่มถูกล็อกสมาชิกอัตโนมัติ)"
            : "ปฏิเสธคำขอเรียบร้อยแล้ว (นักศึกษาสามารถเลือกยื่นขอใหม่ได้)"
        );
    });
  };

  // For invited student: accept / decline
  const handleInvitationResponse = (membershipId: string, accept: boolean) => {
    startTransition(async () => {
      const res = await respondInvitationAction(membershipId, accept);
      if (res?.error) setErrorMsg(res.error);
      else setSuccessMsg(accept ? "ตอบรับเข้าร่วมกลุ่มเรียบร้อยแล้ว" : "ปฏิเสธคำเชิญเรียบร้อยแล้ว");
    });
  };

  // Invite member
  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim() || !group?.id) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const res = await inviteMemberAction(group.id, inviteCode);
      if (res?.error) setErrorMsg(res.error);
      else {
        setSuccessMsg(`ส่งคำเชิญให้นักศึกษารหัส ${inviteCode} เรียบร้อยแล้ว (รอเพื่อนกดยอมรับ)`);
        setInviteCode("");
      }
    });
  };

  // Cancel pending request to advisor
  const handleCancelAdvisorRequest = () => {
    if (!group?.id) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const res = await cancelAdvisorRequestAction(group.id);
      if (res?.error) setErrorMsg(res.error);
      else setSuccessMsg("ยกเลิกคำขอที่ปรึกษาเรียบร้อยแล้ว ท่านสามารถเลือกยื่นขออาจารย์ท่านอื่นได้");
    });
  };

  // Request advisor (strictly 1 advisor at a time)
  const handleRequestAdvisor = (advisorId: string) => {
    if (!group?.id) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const res = await requestAdvisorAction(group.id, advisorId);
      if (res?.error) setErrorMsg(res.error);
      else {
        setSuccessMsg("ยื่นคำขอเลือกอาจารย์ที่ปรึกษาในระบบเรียบร้อยแล้ว (รออาจารย์กดยอมรับ)");
        setIsAdvisorModalOpen(false);
      }
    });
  };

  const isPendingAdvisor = group?.status === "PENDING_ADVISOR";
  const hasLockedAdvisor = group?.isLocked && group?.advisorId;
  const isDefensePassed = group?.topicDefense?.status === "PASSED";
  const canEditProjectTitle = Boolean(group && (!isDefensePassed || user?.role === "ADMIN"));

  const acceptedMembers = group?.members?.filter((m: any) => m.status === "ACCEPTED") || [];
  const pendingMembers = group?.members?.filter((m: any) => m.status === "PENDING") || [];
  const isLeader = acceptedMembers.some(
    (m: any) => m.userId === user?.id && m.roleInGroup === "LEADER"
  );

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
          <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
            ขั้นตอนที่ 1: การจับกลุ่มและเลือกอาจารย์ที่ปรึกษา
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          ข้อมูลกลุ่มและที่ปรึกษาโครงงาน
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          นักศึกษาจับกลุ่มหรือทำเดี่ยว → ยื่นคำขอเลือกอาจารย์ที่ปรึกษาในระบบ → อาจารย์กดยอมรับ (ล็อกกลุ่ม)
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Invitations Waiting for this student */}
      {pendingInvitations.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 shadow-xs">
          <h3 className="text-sm font-bold text-amber-950 mb-2">
            คำเชิญเข้าร่วมกลุ่มที่คุณได้รับ ({pendingInvitations.length})
          </h3>
          <div className="space-y-2">
            {pendingInvitations.map((inv) => (
              <div
                key={inv.id}
                className="p-3 bg-white rounded-xl border border-amber-200 flex items-center justify-between"
              >
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{inv.group.titleTh}</h4>
                  <p className="text-[11px] text-slate-500">รหัสโครงงาน: {inv.group.projectCode}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleInvitationResponse(inv.id, true)}
                    disabled={isPending}
                    className="px-3 py-1 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700"
                  >
                    ยอมรับ
                  </button>
                  <button
                    onClick={() => handleInvitationResponse(inv.id, false)}
                    disabled={isPending}
                    className="px-3 py-1 rounded-lg text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200"
                  >
                    ปฏิเสธ
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* If Student doesn't have a group yet */}
      {!group && user.role === "STUDENT" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm max-w-xl">
          <h3 className="text-base font-bold text-slate-800 mb-1">
            จัดตั้งโครงงานใหม่ (สามารถทำเดี่ยวหรือจับกลุ่มได้)
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            ผู้สร้างกลุ่มถือเป็นหัวหน้าโครงงาน และสามารถเชิญเพื่อนเพิ่มในภายหลังได้ หรือเลือกทำคนเดียวได้
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setErrorMsg(null);
              setSuccessMsg(null);
              const fd = new FormData(e.currentTarget);
              startTransition(async () => {
                const res = await createProjectGroupAction(fd);
                if (res?.error) setErrorMsg(res.error);
              });
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ชื่อโครงงานภาษาไทย *
              </label>
              <input
                type="text"
                name="titleTh"
                required
                placeholder="เช่น ระบบติดตามโครงงานนักศึกษา..."
                className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ชื่อโครงงานภาษาอังกฤษ (เฉพาะภาษาอังกฤษ) *
              </label>
              <input
                type="text"
                name="titleEn"
                required
                pattern="^(?=.*[A-Za-z])[A-Za-z0-9\s.,:;'&quot;+()\-_/&amp;@#%?!]+$"
                title="กรุณากรอกเฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และเครื่องหมายวรรคตอนทั่วไปเท่านั้น (ห้ามใช้ภาษาไทยหรือภาษาอื่น)"
                placeholder="เช่น Student Project Management System..."
                className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 shadow-sm"
            >
              {isPending ? "กำลังสร้างโครงงาน..." : "สร้างโครงงาน (เริ่มดำเนินงาน)"}
            </button>
          </form>
        </div>
      )}

      {/* Group Details Card */}
      {group && (
        <div className="space-y-6">
          {/* Top Group Information Banner */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex-1 min-w-[280px]">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="px-2.5 py-0.5 rounded-lg text-xs font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {group.projectCode || "PROJECT"}
                  </span>
                  {canEditProjectTitle ? (
                    !isEditingTitle && (
                      <button
                        type="button"
                        onClick={() => setIsEditingTitle(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-0.5 rounded-lg transition"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>แก้ไขชื่อโครงงาน (แก้ได้จนกว่าจะสอบผ่าน ทค.1)</span>
                      </button>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                      <Lock className="w-3 h-3" />
                      <span>ล็อกชื่อโครงงานแล้ว (ผ่าน ทค.1 สมบูรณ์)</span>
                    </span>
                  )}
                </div>

                {isEditingTitle ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      const fd = new FormData(e.currentTarget);
                      startTransition(async () => {
                        const res = await updateProjectGroupAction(fd);
                        if (res?.error) setErrorMsg(res.error);
                        else {
                          setSuccessMsg("อัปเดตชื่อโครงงานภาษาไทยและภาษาอังกฤษเรียบร้อยแล้ว");
                          setIsEditingTitle(false);
                        }
                      });
                    }}
                    className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <input type="hidden" name="groupId" value={group.id} />
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        ชื่อโครงงานภาษาไทย *
                      </label>
                      <input
                        type="text"
                        name="titleTh"
                        defaultValue={group.titleTh}
                        required
                        className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-indigo-500 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        ชื่อโครงงานภาษาอังกฤษ (เฉพาะภาษาอังกฤษ) *
                      </label>
                      <input
                        type="text"
                        name="titleEn"
                        defaultValue={group.titleEn || ""}
                        required
                        pattern="^(?=.*[A-Za-z])[A-Za-z0-9\s.,:;'&quot;+()\-_/&amp;@#%?!]+$"
                        title="กรุณากรอกเฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และเครื่องหมายวรรคตอนทั่วไปเท่านั้น (ห้ามใช้ภาษาไทยหรือภาษาอื่น)"
                        className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-indigo-500 bg-white"
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={isPending}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 shadow-xs"
                      >
                        {isPending ? "กำลังบันทึก..." : "บันทึกชื่อโครงงาน"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingTitle(false)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </form>
                ) : (
                  <div>
                    <h3 className="text-xl font-black text-slate-800 tracking-tight leading-snug">
                      {group.titleTh}
                    </h3>
                    {group.titleEn && (
                      <p className="text-xs text-slate-400 font-medium mt-0.5">{group.titleEn}</p>
                    )}
                  </div>
                )}
              </div>

              <div className="shrink-0">
                {group.isLocked ? (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs">
                    <Lock className="w-3.5 h-3.5" />
                    ล็อกสมาชิกแล้ว (ที่ปรึกษาตอบรับแล้ว)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
                    <Clock className="w-3.5 h-3.5" />
                    แก้ไขสมาชิกได้ (ยังไม่มีที่ปรึกษา)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 7 : 5 Split Grid (Members vs Advisor) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (7 cols): Members & Invitations */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-600" />
                    <h4 className="text-sm font-bold text-slate-800">
                      สมาชิกในโครงงาน ({acceptedMembers.length} คน)
                    </h4>
                  </div>
                  {!group.isLocked && (
                    <span className="text-[11px] text-slate-400">
                      * ทำเดี่ยวหรือเชิญเพื่อนได้
                    </span>
                  )}
                </div>

                {/* Grid of Accepted Members */}
                <div className="space-y-3">
                  {acceptedMembers.map((m: any) => {
                    const isLeaderMember = m.roleInGroup === "LEADER";
                    const isCurrentUser = m.userId === user.id;

                    return (
                      <div
                        key={m.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-all flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                              isLeaderMember
                                ? "bg-amber-100 text-amber-900 ring-2 ring-amber-200"
                                : "bg-indigo-100 text-indigo-700"
                            }`}
                          >
                            {m.user?.name?.charAt(0) || "U"}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-bold text-slate-800">{m.user?.name}</p>
                              {isCurrentUser && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200/80 text-slate-600 font-semibold">
                                  (ตัวคุณ)
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500">
                              รหัสนักศึกษา: {m.user?.studentCode || "-"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isLeaderMember ? (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1 shadow-2xs">
                              👑 หัวหน้าโครงงาน
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1 shadow-2xs">
                              👤 สมาชิก
                            </span>
                          )}

                          {!group.isLocked && isLeader && !isLeaderMember && (
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`คุณต้องการลบ ${m.user.name} ออกจากกลุ่มใช่หรือไม่?`)) {
                                  startTransition(async () => {
                                    const res = await removeMemberAction(group.id, m.userId);
                                    if (res?.error) setErrorMsg(res.error);
                                    else setSuccessMsg(`ลบ ${m.user.name} ออกจากกลุ่มเรียบร้อยแล้ว`);
                                  });
                                }
                              }}
                              title="ลบสมาชิกออกจากกลุ่ม"
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pending Invitations Section */}
                {pendingMembers.length > 0 && (
                  <div className="mt-4 p-3.5 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 space-y-2">
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                      <span className="text-xs font-bold text-amber-950">
                        คำเชิญที่รอเพื่อนกดตอบรับ ({pendingMembers.length} คน)
                      </span>
                    </div>

                    <div className="space-y-2">
                      {pendingMembers.map((m: any) => (
                        <div
                          key={m.id}
                          className="p-2.5 rounded-lg bg-white border border-amber-200/80 flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-bold text-slate-800">{m.user?.name}</span>
                            <span className="text-slate-500 ml-2">
                              (รหัส: {m.user?.studentCode || "-"})
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                              ⏰ รอเพื่อนตอบรับ
                            </span>
                            {isLeader && !group.isLocked && (
                              <button
                                type="button"
                                onClick={() => {
                                  startTransition(async () => {
                                    const res = await cancelInvitationAction(m.id);
                                    if (res?.error) setErrorMsg(res.error);
                                    else setSuccessMsg("ยกเลิกคำเชิญเรียบร้อยแล้ว");
                                  });
                                }}
                                className="text-[11px] font-semibold text-rose-600 hover:underline"
                              >
                                ยกเลิกคำเชิญ
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Add member input (Leader only & if not locked) */}
                {!group.isLocked && isLeader && (
                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      เชิญเพื่อนเข้าร่วมกลุ่ม (ใช้รหัสนักศึกษา):
                    </label>
                    <form onSubmit={handleInvite} className="flex gap-2">
                      <div className="relative flex-1">
                        <UserPlus className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                        <input
                          type="text"
                          value={inviteCode}
                          onChange={(e) => setInviteCode(e.target.value)}
                          placeholder="กรอกรหัสนักศึกษาเพื่อน เช่น 65010002"
                          className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={isPending || !inviteCode.trim()}
                        className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 transition shadow-xs"
                      >
                        เชิญเข้ากลุ่ม
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column (5 cols): Advisor Section */}
            <div className="lg:col-span-5 space-y-6">
              {group.advisor ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-purple-600" />
                      <h4 className="text-sm font-bold text-slate-800">อาจารย์ที่ปรึกษาโครงงาน</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAdvisorModalOpen(true)}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline"
                    >
                      ดูทำเนียบอาจารย์ทั้งหมด →
                    </button>
                  </div>

                  <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-100 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl bg-purple-600 text-white font-black flex items-center justify-center text-base shrink-0 shadow-2xs">
                        {group.advisor.name?.charAt(0) || "อ"}
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700">
                          {group.advisor.department || "อาจารย์ที่ปรึกษาโครงงาน"}
                        </span>
                        <h4 className="text-base font-bold text-slate-800 leading-snug">
                          {group.advisor.name}
                        </h4>
                        {group.advisor.email && (
                          <p className="text-[11px] text-slate-500 mt-0.5">{group.advisor.email}</p>
                        )}
                      </div>
                    </div>

                    {group.advisor.expertise && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {String(group.advisor.expertise)
                          .split(",")
                          .map((t) => t.trim())
                          .filter(Boolean)
                          .map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white text-purple-800 border border-purple-200"
                            >
                              {tag}
                            </span>
                          ))}
                      </div>
                    )}

                    {group.advisor.bio && (
                      <p className="text-xs text-slate-600 bg-white/80 p-3 rounded-xl border border-purple-100 leading-relaxed whitespace-pre-wrap">
                        {group.advisor.bio}
                      </p>
                    )}

                    <div className="pt-3 border-t border-purple-100 flex items-center justify-between">
                      {group.isLocked ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                          <CheckCircle className="w-3.5 h-3.5" />
                          ตอบรับเป็นที่ปรึกษาแล้ว (ผ่าน ทค.1 ด่าน 1/3)
                        </span>
                      ) : (
                        <div className="flex flex-col gap-2 w-full">
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 w-fit">
                            <Clock className="w-3.5 h-3.5" />
                            รออาจารย์กดยอมรับในระบบ
                          </span>
                          {isLeader && (
                            <div className="flex flex-wrap items-center gap-3 pt-1">
                              <button
                                type="button"
                                onClick={() => setIsAdvisorModalOpen(true)}
                                className="text-xs font-bold text-indigo-600 hover:underline"
                              >
                                ดูโปรไฟล์อาจารย์ท่านอื่น
                              </button>
                              <button
                                type="button"
                                onClick={handleCancelAdvisorRequest}
                                disabled={isPending}
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                ยกเลิกคำขอนี้
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* Clean Trigger Card for Opening the Floating Advisor Directory Modal */
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
                  <div className="pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-indigo-600" />
                      <h4 className="text-sm font-bold text-slate-800">
                        อาจารย์ที่ปรึกษาโครงงาน (ด่านที่ 1/3 ของ ทค.1)
                      </h4>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      เปิดทำเนียบอาจารย์เพื่อดูข้อมูลความเชี่ยวชาญ แนวทางการรับนักศึกษา ผลงาน และโครงงานในความดูแลแบบเต็มหน้าจอ
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50/80 via-purple-50/50 to-slate-50 border border-indigo-100 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex -space-x-2">
                        {advisors.slice(0, 5).map((adv) => (
                          <div
                            key={adv.id}
                            title={adv.name}
                            className="w-9 h-9 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center ring-2 ring-white shadow-2xs"
                          >
                            {adv.name?.charAt(0) || "อ"}
                          </div>
                        ))}
                      </div>
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white text-indigo-700 border border-indigo-200 shadow-2xs">
                        พร้อมรับคำขอ {advisors.length} ท่าน
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      เมื่อสมาชิกในกลุ่มกดยอมรับเข้ากลุ่มครบทุกคนแล้ว หัวหน้าโครงงานสามารถคลิกปุ่มด้านล่างเพื่อเลือกและยื่นขออาจารย์ที่ปรึกษาได้ทีละ 1 ท่าน
                    </p>

                    <button
                      type="button"
                      onClick={() => setIsAdvisorModalOpen(true)}
                      className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition flex items-center justify-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>เปิดทำเนียบและเลือกอาจารย์ที่ปรึกษา ({advisors.length} ท่าน)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* =========================================================================
              FLOATING MODAL: ทำเนียบและโปรไฟล์อาจารย์ที่ปรึกษา (Advisor Directory Modal)
             ========================================================================= */}
          {isAdvisorModalOpen && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
              onClick={() => setIsAdvisorModalOpen(false)}
            >
              <div
                className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/80 shrink-0">
                  <div>
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                      <span className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider">
                        Advisor & Specialist Directory
                      </span>
                    </div>
                    <h3 className="text-lg font-black text-slate-900 mt-0.5">
                      ทำเนียบอาจารย์ที่ปรึกษาโครงงาน ({advisors.length} ท่าน)
                    </h3>
                    <p className="text-xs text-slate-500">
                      ดูรายละเอียดความเชี่ยวชาญ แนวทางการรับนักศึกษา และโครงงานที่อาจารย์ดูแลอยู่ก่อนตัดสินใจยื่นคำขอ
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsAdvisorModalOpen(false)}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition"
                    aria-label="ปิดหน้าต่าง"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>

                {/* Search & Expertise Filter Bar */}
                {(() => {
                  const allTags = Array.from(
                    new Set(
                      advisors.flatMap((a) =>
                        String(a.expertise || "")
                          .split(",")
                          .map((t) => t.trim())
                          .filter(Boolean)
                      )
                    )
                  );

                  const filteredAdvisors = advisors.filter((a) => {
                    const q = advisorSearch.trim().toLowerCase();
                    const matchesSearch =
                      !q ||
                      String(a.name || "").toLowerCase().includes(q) ||
                      String(a.expertise || "").toLowerCase().includes(q) ||
                      String(a.bio || "").toLowerCase().includes(q) ||
                      String(a.department || "").toLowerCase().includes(q);

                    const matchesTag =
                      selectedExpertiseTag === "ALL" ||
                      String(a.expertise || "")
                        .split(",")
                        .map((t) => t.trim())
                        .includes(selectedExpertiseTag);

                    return matchesSearch && matchesTag;
                  });

                  const renderBioWithLinks = (bioText: string) => {
                    const urlRegex = /(https?:\/\/[^\s]+)/g;
                    const parts = bioText.split(urlRegex);
                    return parts.map((part, idx) =>
                      /^https?:\/\//.test(part) ? (
                        <a
                          key={idx}
                          href={part}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 font-bold underline break-all hover:text-indigo-800"
                        >
                          {part}
                        </a>
                      ) : (
                        <span key={idx}>{part}</span>
                      )
                    );
                  };

                  return (
                    <>
                      <div className="px-6 py-3.5 border-b border-slate-100 bg-white space-y-2.5 shrink-0">
                        <input
                          type="text"
                          value={advisorSearch}
                          onChange={(e) => setAdvisorSearch(e.target.value)}
                          placeholder="ค้นหาชื่ออาจารย์, ความเชี่ยวชาญ (เช่น AI, Web, IoT, Network, Game) หรือแนวทางโครงงาน..."
                          className="w-full text-xs p-2.5 px-3.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />

                        {allTags.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold text-slate-400 mr-1">
                              กรองตามความเชี่ยวชาญ:
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedExpertiseTag("ALL")}
                              className={`text-[11px] font-bold px-2.5 py-1 rounded-full transition ${
                                selectedExpertiseTag === "ALL"
                                  ? "bg-indigo-600 text-white shadow-2xs"
                                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                              }`}
                            >
                              ทั้งหมด ({advisors.length})
                            </button>
                            {allTags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setSelectedExpertiseTag(tag)}
                                className={`text-[11px] font-bold px-2.5 py-1 rounded-full transition ${
                                  selectedExpertiseTag === tag
                                    ? "bg-indigo-600 text-white shadow-2xs"
                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                }`}
                              >
                                {tag}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Scrollable Advisor Profile Cards */}
                      <div className="p-6 overflow-y-auto space-y-4 flex-1 bg-slate-50/50">
                        {filteredAdvisors.length === 0 ? (
                          <div className="p-10 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
                            ไม่พบอาจารย์ที่ปรึกษาที่ตรงกับคำค้นหา
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {filteredAdvisors.map((adv) => {
                              const advisedList = adv.advisedGroups || [];
                              const advisedCount = advisedList.length;
                              const isCurrentAdvisor = group?.advisorId === adv.id;
                              const isPendingThis = isCurrentAdvisor && isPendingAdvisor;
                              const tags = String(adv.expertise || "")
                                .split(",")
                                .map((t) => t.trim())
                                .filter(Boolean);

                              return (
                                <div
                                  key={adv.id}
                                  className={`p-5 rounded-2xl border bg-white shadow-2xs flex flex-col justify-between gap-4 transition ${
                                    isCurrentAdvisor
                                      ? "border-indigo-400 ring-2 ring-indigo-100"
                                      : "border-slate-200 hover:border-indigo-300"
                                  }`}
                                >
                                  <div className="space-y-3">
                                    {/* Top Identity Row */}
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white font-black text-base flex items-center justify-center shrink-0 shadow-xs">
                                          {adv.name?.charAt(0) || "อ"}
                                        </div>
                                        <div className="min-w-0">
                                          <h4 className="text-sm font-black text-slate-900 truncate">
                                            {adv.name}
                                          </h4>
                                          <p className="text-[11px] text-slate-500 truncate">
                                            {adv.department || "แผนกวิชาเทคโนโลยีคอมพิวเตอร์"}
                                          </p>
                                          {adv.email && (
                                            <p className="text-[11px] text-indigo-600 font-medium truncate">
                                              {adv.email}
                                            </p>
                                          )}
                                        </div>
                                      </div>

                                      <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 shrink-0">
                                        ดูแล {advisedCount} กลุ่ม
                                      </span>
                                    </div>

                                    {/* Expertise Pills */}
                                    {tags.length > 0 && (
                                      <div className="space-y-1">
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                          ความเชี่ยวชาญเฉพาะทาง:
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                          {tags.map((tag) => (
                                            <span
                                              key={tag}
                                              className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-purple-50 text-purple-800 border border-purple-200/80"
                                            >
                                              {tag}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {/* Full Bio & Portfolio Links */}
                                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 space-y-1">
                                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                                        แนวทางการรับเป็นที่ปรึกษา / หัวข้อที่สนใจ & ลิงก์ผลงาน:
                                      </span>
                                      <p className="whitespace-pre-wrap leading-relaxed">
                                        {adv.bio
                                          ? renderBioWithLinks(adv.bio)
                                          : "ยินดีให้คำปรึกษาโครงงานนักศึกษาทั้งระดับ ปวช. และ ปวส. ในสาขาที่เกี่ยวข้อง"}
                                      </p>
                                    </div>

                                    {/* Currently Advised Projects */}
                                    {advisedCount > 0 && (
                                      <div className="space-y-1 text-[11px]">
                                        <span className="font-bold text-slate-500 block">
                                          โครงงานในความดูแลปัจจุบัน ({advisedCount}):
                                        </span>
                                        <ul className="space-y-1 text-slate-600">
                                          {advisedList.slice(0, 3).map((gItem: any) => (
                                            <li
                                              key={gItem.id}
                                              className="truncate flex items-center gap-1.5"
                                            >
                                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700">
                                                {gItem.projectCode || "PRJ"}
                                              </span>
                                              <span className="truncate">{gItem.titleTh}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}
                                  </div>

                                  {/* Action Footer */}
                                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                                    {group.isLocked && isCurrentAdvisor ? (
                                      <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                                        <CheckCircle className="w-4 h-4" />
                                        <span>อาจารย์ที่ปรึกษาของกลุ่มคุณ</span>
                                      </span>
                                    ) : group.isLocked ? (
                                      <span className="text-[11px] text-slate-400">
                                        กลุ่มมีที่ปรึกษาแล้ว
                                      </span>
                                    ) : !isLeader ? (
                                      <span className="text-[11px] text-slate-400">
                                        เฉพาะหัวหน้าโครงงานยื่นขอได้
                                      </span>
                                    ) : isPendingThis ? (
                                      <div className="flex items-center justify-between w-full">
                                        <span className="text-xs font-bold text-amber-700">
                                          ⏳ กำลังรออาจารย์ตอบรับ
                                        </span>
                                        <button
                                          type="button"
                                          onClick={handleCancelAdvisorRequest}
                                          disabled={isPending}
                                          className="px-3 py-1.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200"
                                        >
                                          ยกเลิกคำขอ
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleRequestAdvisor(adv.id)}
                                        disabled={isPending || isPendingAdvisor}
                                        className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 transition shadow-xs flex items-center justify-center gap-1.5"
                                      >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>
                                          {isPendingAdvisor
                                            ? "มีคำขอที่ปรึกษาค้างอยู่ (ยกเลิกคำขอเดิมก่อน)"
                                            : `ยื่นขอ ${adv.name.split(" ")[0]} เป็นที่ปรึกษา`}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Danger Zone: Disband or Leave Group (Subtle & Placed at the bottom) */}
          {!group.isLocked && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-bold text-slate-700 block">
                  ⚙️ การจัดการสถานะโครงงาน
                </span>
                <p className="text-slate-500 text-[11px] mt-0.5">
                  คุณสามารถออกจากกลุ่มหรือยุบกลุ่มได้เฉพาะช่วงที่ยังไม่มีอาจารย์ที่ปรึกษาตอบรับ
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!isLeader && (
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        confirm(
                          "คุณแน่ใจหรือไม่ว่าต้องการออกจากกลุ่มนี้? หากออกแล้วคุณจะสามารถไปสร้างกลุ่มใหม่หรือไปอยู่กลุ่มอื่นได้"
                        )
                      ) {
                        startTransition(async () => {
                          const res = await leaveGroupAction(group.id);
                          if (res?.error) setErrorMsg(res.error);
                          else setSuccessMsg("ออกจากกลุ่มเรียบร้อยแล้ว");
                        });
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-100/70 border border-rose-200 transition"
                  >
                    ออกจากกลุ่ม
                  </button>
                )}

                {isLeader && (
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        confirm(
                          "คุณแน่ใจหรือไม่ว่าต้องการยุบกลุ่มโครงงานนี้? ข้อมูลกลุ่มจะถูกลบและสมาชิกทุกคนจะกลายเป็นอิสระ"
                        )
                      ) {
                        startTransition(async () => {
                          const res = await disbandProjectGroupAction(group.id);
                          if (res?.error) setErrorMsg(res.error);
                          else setSuccessMsg("ยุบกลุ่มโครงงานเรียบร้อยแล้ว");
                        });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-100/70 border border-rose-200 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ยุบกลุ่มโครงงาน</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
