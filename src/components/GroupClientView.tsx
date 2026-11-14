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
      else setSuccessMsg("ยื่นคำขอเลือกอาจารย์ที่ปรึกษาในระบบเรียบร้อยแล้ว (รออาจารย์กดยอมรับ)");
    });
  };

  const isPendingAdvisor = group?.status === "PENDING_ADVISOR";
  const hasLockedAdvisor = group?.isLocked && group?.advisorId;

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
            action={async (fd) => {
              const res = await createProjectGroupAction(fd);
              if (res?.error) setErrorMsg(res.error);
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
                ชื่อโครงงานภาษาอังกฤษ (ถ้ามี)
              </label>
              <input
                type="text"
                name="titleEn"
                placeholder="เช่น Student Project Management System..."
                className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm"
            >
              {isPending ? "กำลังสร้างโครงงาน..." : "สร้างโครงงาน (เริ่มดำเนินงาน)"}
            </button>
          </form>
        </div>
      )}

      {/* Group Details Card */}
      {group && (
        <div className="space-y-6">
          {/* Top Group Information Box */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 mb-4">
              <div className="flex-1 min-w-[280px]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-indigo-700">{group.projectCode}</span>
                  {!group.isLocked && (
                    <button
                      type="button"
                      onClick={() => setIsEditingTitle(!isEditingTitle)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded-lg transition"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{isEditingTitle ? "ปิดการแก้ไข" : "แก้ไขชื่อโครงงาน"}</span>
                    </button>
                  )}
                </div>

                {isEditingTitle ? (
                  <form
                    action={async (fd) => {
                      const res = await updateProjectGroupAction(fd);
                      if (res?.error) setErrorMsg(res.error);
                      else {
                        setSuccessMsg("อัปเดตชื่อโครงงานเรียบร้อยแล้ว");
                        setIsEditingTitle(false);
                      }
                    }}
                    className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                  >
                    <input type="hidden" name="groupId" value={group.id} />
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        ชื่อโครงงานภาษาไทย:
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
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        ชื่อโครงงานภาษาอังกฤษ (ถ้ามี):
                      </label>
                      <input
                        type="text"
                        name="titleEn"
                        defaultValue={group.titleEn || ""}
                        className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-indigo-500 bg-white"
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={isPending}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs"
                      >
                        {isPending ? "กำลังบันทึก..." : "บันทึกชื่อโครงงาน"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingTitle(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <h3 className="text-lg font-bold text-slate-800 mt-1">{group.titleTh}</h3>
                    {group.titleEn && <p className="text-xs text-slate-400">{group.titleEn}</p>}
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {group.isLocked ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <Lock className="w-3.5 h-3.5" />
                    ล็อกสมาชิกแล้ว (มีที่ปรึกษาตอบรับแล้ว)
                  </span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      <Clock className="w-3.5 h-3.5" />
                      แก้ไขสมาชิกได้ (ยังไม่มีที่ปรึกษา)
                    </span>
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ยุบกลุ่ม</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Members Section */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-indigo-600" />
                  <span>สมาชิกในโครงงาน ({acceptedMembers.length} คน)</span>
                </h4>
                {!group.isLocked && (
                  <span className="text-[11px] text-slate-400">
                    * ทำเดี่ยวได้ หรือเชิญเพื่อน/ออกจากกลุ่มได้ก่อนอาจารย์ที่ปรึกษากดยอมรับ
                  </span>
                )}
              </div>

              {/* Grid of Accepted Members with Position Badges */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {acceptedMembers.map((m: any) => {
                  const isLeaderMember = m.roleInGroup === "LEADER";
                  const isCurrentUser = m.userId === user.id;

                  return (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-200 transition-all shadow-2xs flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                            isLeaderMember
                              ? "bg-amber-100 text-amber-900 ring-2 ring-amber-200"
                              : "bg-indigo-100 text-indigo-700"
                          }`}
                        >
                          {m.user.name.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-slate-800">{m.user.name}</p>
                            {isCurrentUser && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 font-semibold">
                                (ตัวคุณ)
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            รหัสนักศึกษา: {m.user.studentCode || "-"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Position Badge: Leader vs Member */}
                        {isLeaderMember ? (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1 shadow-2xs">
                            👑 หัวหน้าโครงงาน
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1 shadow-2xs">
                            👤 สมาชิก
                          </span>
                        )}

                        {/* Leave button for members or Remove button for leader before lock */}
                        {!group.isLocked && (
                          <>
                            {isCurrentUser && !isLeaderMember && (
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
                                title="ออกจากกลุ่ม"
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 transition"
                              >
                                ออกจากกลุ่ม
                              </button>
                            )}

                            {isLeader && !isLeaderMember && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirm(`คุณต้องการลบ ${m.user.name} ออกจากกลุ่มใช่หรือไม่?`)) {
                                    startTransition(async () => {
                                      const res = await removeMemberAction(group.id, m.userId);
                                      if (res?.error) setErrorMsg(res.error);
                                      else
                                        setSuccessMsg(
                                          `ลบ ${m.user.name} ออกจากกลุ่มเรียบร้อยแล้ว`
                                        );
                                    });
                                  }
                                }}
                                title="ลบสมาชิกออกจากกลุ่ม"
                                className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pending Invitations Section (Separated) */}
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
                          <span className="font-bold text-slate-800">{m.user.name}</span>
                          <span className="text-slate-500 ml-2">
                            (รหัสนักศึกษา: {m.user.studentCode || "-"})
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                            ⏰ รอเพื่อนกดยอมรับ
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

              {/* Add member input (only leader and if not locked) */}
              {!group.isLocked && isLeader && (
                <form onSubmit={handleInvite} className="mt-4 flex gap-2 max-w-md">
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="กรอกรหัสนักศึกษาเพื่อน เช่น 65010002"
                    className="flex-1 text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={isPending || !inviteCode.trim()}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300"
                  >
                    เชิญเพื่อนเข้ากลุ่ม
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Current Advisor Status & Requests */}
          {group.advisor && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center text-xl">
                    👨‍🏫
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700">
                      อาจารย์ที่ปรึกษาประจำโครงงาน
                    </span>
                    <h3 className="text-base font-bold text-slate-800">{group.advisor.name}</h3>
                    <p className="text-xs text-slate-500">{group.advisor.department}</p>
                  </div>
                </div>

                <div className="text-right">
                  {group.isLocked ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                      ✓ ตอบรับเป็นที่ปรึกษาเรียบร้อย
                    </span>
                  ) : (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                        ⏰ รออาจารย์กดยอมรับในระบบ
                      </span>
                      <div>
                        {isLeader && (
                          <button
                            onClick={handleCancelAdvisorRequest}
                            disabled={isPending}
                            className="text-xs text-rose-600 hover:underline"
                          >
                            ยกเลิกคำขอเพื่อเลือกอาจารย์ท่านอื่น
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* If No Advisor Yet: Select Advisor List with Real-time Group Load */}
          {!group.advisor && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  เลือกยื่นขออาจารย์ที่ปรึกษาประจำโครงงาน
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  โปรดปรึกษาอาจารย์ที่ปรึกษาก่อน จากนั้นจึงกดยื่นขอในระบบ (ยื่นได้ทีละ 1 ท่าน)
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {advisors.map((adv) => {
                  const advisedCount = adv.advisedGroups?.length || 0;
                  const isPendingThis = group?.advisorId === adv.id && isPendingAdvisor;

                  return (
                    <div
                      key={adv.id}
                      className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-indigo-300 transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <h4 className="text-sm font-bold text-slate-800">{adv.name}</h4>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                            ดูแลอยู่ {advisedCount} กลุ่ม
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mb-2">{adv.department}</p>

                        {adv.expertise && (
                          <div className="mb-2 p-2.5 rounded-xl bg-white border border-slate-200/80 text-[11px] text-slate-700">
                            <strong className="block text-indigo-900 font-semibold mb-0.5">
                              ความเชี่ยวชาญ:
                            </strong>
                            <p className="line-clamp-2">{adv.expertise}</p>
                          </div>
                        )}

                        {adv.bio && (
                          <p className="text-[11px] text-slate-500 line-clamp-2 mb-4">{adv.bio}</p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200/60 flex items-center justify-between">
                        <span className="text-[10px] text-slate-400">
                          {isPendingAdvisor ? "มีคำขอค้างอยู่" : "พร้อมรับคำขอ"}
                        </span>

                        {isLeader ? (
                          isPendingThis ? (
                            <button
                              onClick={handleCancelAdvisorRequest}
                              disabled={isPending}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200"
                            >
                              ยกเลิกคำขอ
                            </button>
                          ) : (
                            <button
                              onClick={() => handleRequestAdvisor(adv.id)}
                              disabled={isPending || isPendingAdvisor}
                              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 transition shadow-xs"
                            >
                              {isPendingAdvisor ? "รอผลคำขอเดิม" : "ยื่นขอเป็นที่ปรึกษา"}
                            </button>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">
                            (เฉพาะหัวหน้าโครงงานเป็นผู้ยื่นขอ)
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
