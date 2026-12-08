"use client";

import { useState } from "react";
import { GraduationCap } from "lucide-react";

export function DeptLogoBadge({ className = "mx-auto mb-3" }: { className?: string }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`w-[52px] h-[52px] rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-200/80 flex items-center justify-center overflow-hidden ${className}`}
    >
      {!imgFailed ? (
        <img
          src="/dept-logo.png"
          alt="โลโก้แผนกวิชาเทคโนโลยีคอมพิวเตอร์"
          width={44}
          height={44}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain rounded-full"
        />
      ) : (
        <div className="w-full h-full rounded-full bg-primary-container text-primary flex items-center justify-center">
          <GraduationCap className="w-6 h-6" strokeWidth={1.75} />
        </div>
      )}
    </div>
  );
}
