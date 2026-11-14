import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ระบบติดตามโครงงานนักศึกษา (Student Project Management)",
  description: "ระบบติดตามและตรวจเอกสารโครงงาน 2 ระดับ พร้อมกลไกกล่องส่งงานเดียวและ Sticky Feedback",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body className="antialiased bg-slate-50 text-slate-900 min-h-screen">
        {children}
      </body>
    </html>
  );
}

