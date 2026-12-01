import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeBoot } from "@/components/shell/ThemeBoot";
import { Noto_Sans_KR } from "next/font/google";
import { ErrorCatcher } from "@/components/shell/ErrorCatcher";

/**
 * 기본 서체 — Noto Sans KR 하나(기준서 v5.1 §1). next/font 가 빌드 때 받아 우리 서버에서 함께 내보낸다(외부 CDN 의존 없음).
 * 한글 글자는 구글이 나눠 둔 조각(unicode-range)으로 필요한 것만 내려받는다. 라틴 조각만 미리 불러온다.
 */
const notoSansKr = Noto_Sans_KR({
  subsets: ["latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-noto-kr",
  fallback: ["Apple SD Gothic Neo", "Malgun Gothic", "sans-serif"],
});

export const metadata: Metadata = {
  title: "KPJK Consulting AX",
  description: "케이피제이케이코퍼레이션 — 기업컨설팅 운영 AX + 기업고객 Portal",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#171b20",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" data-theme="kpjk" data-font="s" className={notoSansKr.variable} suppressHydrationWarning>
      <body className="min-h-full">
        <ThemeBoot />
        <ErrorCatcher />
        {children}
      </body>
    </html>
  );
}
