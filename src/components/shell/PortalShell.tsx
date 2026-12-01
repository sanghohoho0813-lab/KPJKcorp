"use client";

import { Icon3D, PORTAL_ICON } from "@/components/domain/portal/Icon3D";
import { type ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Briefcase, CalendarDays, Eye, FileCheck2, FolderUp, HelpCircle, Home, LayoutDashboard, LogOut, Menu, MessageSquare, Sparkles, UserRound, ChevronRight, Megaphone, Building2, Footprints } from "lucide-react";
import { useStore, useCurrentUser, usePortalCompanyId } from "@/lib/store";
import { useUi } from "@/lib/ui-store";
import { useIsMobile, useIsPreviewFrame } from "@/lib/hooks";
import { NotificationBell } from "./Notifications";
import { DevicePreviewButton, DevicePreviewOverlay } from "./DevicePreview";
import { Tutorial } from "./Tutorial";
import { FontScaleStepper } from "./FontScale";
import { Presentation } from "./Presentation";
import { Toaster } from "@/components/ui/Toaster";
import { ServerBanner } from "./ServerBanner";
import { ReLoginDialog } from "./ReLoginDialog";
import { LivePopups } from "./LivePopups";
import { PasswordNudge } from "@/components/domain/MyPassword";
import { Drawer, Modal } from "@/components/ui/overlay";
import { LiveClock } from "./LiveClock";
import { Avatar, PageSkeleton, cx } from "@/components/ui/ui";
import { AiReadyModal, DraftModal } from "@/components/ai/AiModals";

const NAV = [
  { href: "/portal", label: "홈", icon: <Home size={20} /> },
  { href: "/portal/projects", label: "내 프로젝트", icon: <Briefcase size={20} /> },
  { href: "/portal/documents", label: "요청자료", icon: <FolderUp size={20} /> },
  { href: "/portal/schedule", label: "일정", icon: <CalendarDays size={20} /> },
  { href: "/portal/results", label: "완료자료", icon: <FileCheck2 size={20} /> },
  { href: "/portal/services", label: "함께 검토", icon: <Sparkles size={20} /> },
  { href: "/portal/programs", label: "지원사업", icon: <Megaphone size={20} /> },
  { href: "/portal/inquiries", label: "문의하기", icon: <MessageSquare size={20} /> },
  { href: "/portal/self", label: "스스로 준비하기", icon: <Footprints size={20} /> },
  { href: "/portal/company", label: "우리 회사", icon: <Building2 size={20} /> },
  { href: "/portal/notifications", label: "알림", icon: <Bell size={20} /> },
  { href: "/portal/me", label: "내 정보", icon: <UserRound size={20} /> },
];

function isActive(pathname: string, href: string) {
  return href === "/portal" ? pathname === "/portal" : pathname.startsWith(href);
}

function PreviewBar({ companyName }: { companyName: string }) {
  const companies = useStore((s) => s.companies);
  const setPreview = useStore((s) => s.setPortalPreview);
  const [pick, setPick] = useState(false);
  return (
    <>
      <div className="flex items-center justify-between gap-2 bg-shell px-4 py-2 text-[0.8rem] text-white md:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 whitespace-nowrap rounded-md bg-accent px-1.5 py-0.5 text-[0.65rem] font-bold text-accent-ink">미리보기</span>
          <span className="truncate"><span className="hidden sm:inline">고객이 보는 화면입니다 · </span><b>{companyName}</b></span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button onClick={() => setPick(true)} className="pressable whitespace-nowrap rounded-md px-2 py-1 font-semibold text-shell-text-2 hover:bg-white/10">기업 변경</button>
          <Link href="/ax/dashboard" className="pressable flex items-center gap-1 whitespace-nowrap rounded-md bg-white/10 px-2.5 py-1 font-semibold hover:bg-white/20">
            <LayoutDashboard size={14} /> <span className="hidden sm:inline">Business AX 보기</span><span className="sm:hidden">AX</span>
          </Link>
        </div>
      </div>
      <Modal open={pick} onClose={() => setPick(false)} title="미리보기 기업 변경" size="sm">
        <div className="space-y-1.5">
          {companies.map((c) => (
            <button key={c.id} onClick={() => { setPreview(c.id); setPick(false); }} className="pressable flex w-full items-center justify-between rounded-xl border border-line px-4 py-3 text-left hover:bg-surface-2">
              <span className="font-semibold">{c.name}</span>
              <ChevronRight size={16} className="text-ink-3" />
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}

export function PortalShell({ children }: { children: ReactNode }) {
  const hydrated = useStore((s) => s.hydrated);
  const session = useStore((s) => s.session);
  const settings = useStore((s) => s.settings);
  const setPreview = useStore((s) => s.setPortalPreview);
  const logout = useStore((s) => s.logout);
  const companies = useStore((s) => s.companies);
  const user = useCurrentUser();
  const companyId = usePortalCompanyId();
  const company = companies.find((c) => c.id === companyId);
  const openTutorial = useUi((s) => s.openTutorial);
  const router = useRouter();
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const inFrame = useIsPreviewFrame();
  // 아래 탭 '자료제출'에 낼 자료 수 — 앱처럼 숫자 동그라미
  const docsOpen = useStore((s) => s.docRequests.filter((d) => d.companyId === companyId && (d.status === "requested" || d.status === "revision")).length);

  // 고객 화면 디자인(.portal-ui)은 창(body 로 나감)에도 걸려야 해서 html 에도 붙인다 — 내부 화면으로 나가면 뗀다
  useEffect(() => {
    document.documentElement.classList.add("portal-ui");
    return () => document.documentElement.classList.remove("portal-ui");
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    // 내부 계정이 미리보기 대상 없이 들어오면 첫 기업으로 보여준다. 서버 모드에는 데모 기업(co_a)이 없다.
    if (session.role !== "client" && !session.portalPreviewCompanyId) {
      const cos = useStore.getState().companies.filter((c) => !c.archived);
      const pick = cos.find((c) => c.id === "co_a")?.id ?? cos[0]?.id;
      if (pick) setPreview(pick);
    }
  }, [hydrated, session, router, setPreview]);

  // First-run tutorial — only auto-opens on the portal home so it never pulls the user away from another screen.
  useEffect(() => {
    if (!hydrated || !session || session.role !== "client" || inFrame) return;
    if (!settings.tutorialDonePortal && pathname === "/portal") {
      const t = setTimeout(() => openTutorial("portal"), 600);
      return () => clearTimeout(t);
    }
  }, [hydrated, session, settings.tutorialDonePortal, inFrame, openTutorial, pathname]);

  const isInternal = session && session.role !== "client";
  const ready = hydrated && session && company;
  const btn = "pressable flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-[0.82rem] font-semibold text-ink-2 hover:bg-surface-2";
  const [allMenu, setAllMenu] = useState(false);

  return (
    <div className="portal-ui min-h-screen bg-canvas">
      {isInternal && company && <PreviewBar companyName={company.name} />}
      {isInternal && (
        <div className="flex items-center gap-2 border-b border-warning/30 bg-warning-bg px-4 py-2 text-[0.8rem] font-semibold text-warning md:px-6">
          <Eye size={14} className="shrink-0" />
          <span>미리보기 중입니다. 상담 요청·관심·공고 문의는 <b>고객 대신 접수</b>로 넣을 수 있습니다. 자료 제출·문의 작성·견적 회신은 고객 계정으로만 합니다.</span>
        </div>
      )}
      {/* 고객 홈(휴대폰)은 머리줄이 아래 브랜드 색 머리와 이어진다 — 앱 첫 화면처럼 경계 없이(globals.css .hdr-brand) */}
      <header className={cx("sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur", pathname === "/portal" && "hdr-brand")}>
        {/* 글자 크기를 키우면 이 줄의 모든 요소가 같이 넓어진다. 줄일 수 있는 것(로고 문구·메뉴)은
            줄어들게 하고, 줄이면 안 되는 것(알림·계정)에만 shrink-0을 준다. */}
        <div className="mx-auto flex h-[var(--header-h)] max-w-[1480px] items-center gap-2 px-4 md:gap-3 md:px-6">
          {/* 휴대폰 · 태블릿: 왼쪽 위 '전체' 메뉴 — 모든 메뉴를 왼쪽 서랍으로(기준서 v5.2 §4) */}
          <button type="button" onClick={() => setAllMenu(true)} aria-label="전체 메뉴 열기" data-testid="portal-menu-button"
            className="portal-menu-btn pressable -ml-1.5 flex h-10 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-surface-2 lg:hidden">
            <Menu size={22} />
          </button>
          <Link href="/portal" className="flex min-w-0 items-center gap-2.5">
            <span className="hdr-logo flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-shell text-[0.65rem] font-black text-white">KPJK</span>
            <span className="truncate text-[1rem] font-bold"><span className="hidden 2xl:inline">KPJK </span>성장 플랫폼</span>
          </Link>
          {/* 메뉴가 잘려 보이면 안 된다 — 아주 넓은 화면(2xl)에서 9개, 넓은 화면(xl)에서 8개, 그보다 좁으면 앞의 6개(나머지는 홈 카드·내 정보에서) */}
          <nav className="portal-nav-inline ml-1 hidden shrink-0 items-center gap-0.5 lg:flex" data-testid="portal-nav">
            {NAV.slice(0, 9).map((n, i) => (
              <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? "page" : undefined} className={cx("pressable lift whitespace-nowrap rounded-full px-3 py-2 text-[0.85rem] font-semibold transition-colors", i >= 6 && i < 8 && "hidden xl:block", i >= 8 && "hidden 2xl:block", isActive(pathname, n.href) ? "bg-soft text-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink")}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex-1" />
          {/* 날짜·요일·시분초 — 늘 보인다(기준서 v5.2 §3). 머리줄 안에는 메뉴가 없는 430~1023px 에서만.
              PC(1024px~)는 메뉴가 머리줄을 채우고 머리줄 폭도 1480px 로 고정이라 자리가 없다 → 아래 얇은 줄.
              좁은 휴대폰 · 큰 글씨도 아래 둘째 줄 */}
          <span className="hdr-optional hidden shrink-0 min-[430px]:flex lg:hidden"><LiveClock compact /></span>
          {/* 고객 화면에서도 글자 크기는 바로 바꿀 수 있어야 한다 — 대표님들 연령대가 넓다. */}
          <FontScaleStepper className="hdr-fs mr-1 shrink-0" />
          <div className="hidden shrink-0 items-center gap-1 lg:flex">
            <DevicePreviewButton className={cx(btn, "hdr-optional")} labelClass="hidden 2xl:inline" />
            {!inFrame && (
              <button onClick={() => openTutorial("portal")} className={btn} title="이용 안내" aria-label="이용 안내">
                <HelpCircle size={18} />
              </button>
            )}
          </div>
          <span className="hdr-bell shrink-0"><NotificationBell audience="client" companyId={companyId} /></span>
          <Link href="/portal/me" className="flex shrink-0 items-center gap-2 pl-1">
            <div className="hdr-who hdr-optional hidden max-w-[180px] whitespace-nowrap text-right leading-tight sm:block lg:hidden 2xl:block">
              <div className="truncate text-[0.82rem] font-bold">{company?.name}</div>
              <div className="truncate text-[0.7rem] text-ink-3">{isInternal ? company?.contactName : user?.name} {isInternal ? company?.contactTitle : user?.title}</div>
            </div>
            <Avatar name={isInternal ? company?.contactName ?? "K" : user?.name ?? "K"} size={38} />
          </Link>
          {!isInternal && (
            <button onClick={() => { logout(); router.push("/login"); }} className="pressable hidden icon-btn text-ink-3 hover:bg-surface-2 hover:text-ink lg:block" title="로그아웃" aria-label="로그아웃">
              <LogOut size={18} />
            </button>
          )}
        </div>
        <div className="hdr-clock-row mx-auto max-w-[1480px] items-center justify-end px-4 md:px-6"><LiveClock bar /></div>
        {/* PC(1024px~): 메뉴 줄 아래 얇은 시계 줄 (큰 글씨에서는 위 줄이 대신 보이므로 hdr-optional 로 숨긴다) */}
        <div className="portal-clock-lg hdr-optional mx-auto hidden h-6 max-w-[1480px] items-center justify-end px-4 md:px-6 lg:flex"><LiveClock bar /></div>
      </header>
      <Drawer open={allMenu} onClose={() => setAllMenu(false)} side="left" width="max-w-[21rem]" title={<span className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-shell text-[0.6rem] font-black text-white">KPJK</span>성장 플랫폼</span>}>
        <div data-testid="portal-menu" className="-mt-1">
          <div className="mb-3 flex items-center gap-3">
            <Avatar name={isInternal ? company?.contactName ?? "K" : user?.name ?? "K"} />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate font-bold">{company?.name}</div>
              <div className="truncate text-[0.75rem] text-ink-3">{isInternal ? company?.contactName : user?.name} {isInternal ? company?.contactTitle : user?.title}</div>
            </div>
          </div>
          <nav aria-label="전체 메뉴" className="space-y-0.5">
            {NAV.map((n) => {
              const on = isActive(pathname, n.href);
              return (
                <Link key={n.href} href={n.href} onClick={() => setAllMenu(false)} aria-current={on ? "page" : undefined}
                  className={cx("pressable flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-[0.95rem]", on ? "bg-soft font-bold text-accent" : "font-semibold text-ink-2 hover:bg-surface-2")}>
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center">{n.icon}</span>
                  <span className="flex-1">{n.label}</span>
                  {n.href === "/portal/documents" && docsOpen > 0 && <span className="tnum rounded-full bg-error px-1.5 text-[0.72rem] font-bold text-white">{docsOpen}</span>}
                </Link>
              );
            })}
          </nav>
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
            <DevicePreviewButton className="pressable flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 py-2 text-[0.85rem] font-semibold text-ink-2 hover:bg-surface-2" />
            {!inFrame && (
              <button type="button" onClick={() => { setAllMenu(false); openTutorial("portal"); }} className="pressable flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 py-2 text-[0.85rem] font-semibold text-ink-2 hover:bg-surface-2">
                <HelpCircle size={17} /> 이용 안내
              </button>
            )}
          </div>
          {!isInternal && (
            <button type="button" onClick={() => { setAllMenu(false); logout(); router.push("/login"); }}
              className="pressable mt-3 flex w-full items-center gap-2.5 rounded-lg border border-line px-3 py-2.5 text-[0.9rem] font-semibold text-ink-2 hover:bg-surface-2">
              <LogOut size={17} className="text-ink-3" /> 로그아웃
            </button>
          )}
        </div>
      </Drawer>
      <main className={cx("mx-auto w-full max-w-[1480px] px-4 py-5 md:px-6 md:py-8", isMobile && "pb-24")}>
          <ServerBanner audience="client" />
          <ReLoginDialog />
          <LivePopups audience="client" />
          <PasswordNudge href="/portal/me#password" />
        {ready && pathname !== "/portal" && <PortalCrumb pathname={pathname} />}
        {ready ? <div key={pathname} className="anim-page">{children}</div> : <PageSkeleton />}
      </main>

      {/* Mobile bottom nav: 홈 / 진행현황 / 자료제출 / 문의 / MY — 지금 화면은 알약 바탕, 낼 자료는 숫자 동그라미 */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 flex border-t border-line/70 bg-surface/95 shadow-[0_-8px_24px_-18px_rgba(23,27,32,0.35)] backdrop-blur lg:hidden" data-testid="portal-tabbar">
        {[
          { href: "/portal", label: "홈" },
          { href: "/portal/projects", label: "진행현황" },
          { href: "/portal/documents", label: "자료제출", badge: docsOpen },
          { href: "/portal/inquiries", label: "문의" },
          { href: "/portal/me", label: "MY" },
        ].map((i) => {
          const on = isActive(pathname, i.href);
          return (
            <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={cx("pressable flex flex-1 flex-col items-center gap-0.5 pb-1 pt-1.5 text-[0.68rem]", on ? "font-bold text-accent" : "font-semibold text-ink-3")}>
              {/* 3D 그림은 지금 화면만 컬러 — 나머지는 흐리게 */}
              <span className={cx("relative flex h-8 w-14 items-center justify-center rounded-full transition-colors", on && "bg-soft")}>
                <Icon3D name={PORTAL_ICON[i.href]} size="1.55rem" muted={!on} />
                {!!i.badge && <span className="tnum absolute -top-1 right-1.5 flex h-[1.15rem] min-w-[1.15rem] items-center justify-center rounded-full bg-error px-1 text-[0.62rem] font-bold text-white ring-2 ring-surface" aria-label={`낼 자료 ${i.badge}건`}>{i.badge}</span>}
              </span>
              {i.label}
            </Link>
          );
        })}
      </nav>
      <AiReadyModal />
      <DraftModal />
      <Tutorial />
      <Presentation />
      <DevicePreviewOverlay />
      <Toaster />
    </div>
  );
}

/** 하위 화면 위 길잡이 — 홈 › 메뉴. 바로가기와 같은 3D 그림으로 "한 플랫폼 안"이라는 것을 보인다 */
function PortalCrumb({ pathname }: { pathname: string }) {
  const n = NAV.filter((x) => x.href !== "/portal").find((x) => isActive(pathname, x.href));
  if (!n) return null;
  return (
    // 휴대폰은 아래 탭이 위치를 알려 준다 — 길잡이는 PC 에서만
    <nav aria-label="현재 위치" className="mb-3 hidden items-center gap-1.5 text-[0.82rem] text-ink-3 lg:flex" data-testid="portal-crumb">
      <Link href="/portal" className="pressable inline-flex min-h-8 items-center rounded-lg px-1.5 font-semibold hover:bg-surface-2 hover:text-ink">우리 회사 홈</Link>
      <ChevronRight size={14} className="shrink-0" />
      {PORTAL_ICON[n.href] ? <Icon3D name={PORTAL_ICON[n.href]} size="1.5rem" /> : <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-surface-2 text-ink-2 [&>svg]:h-3.5 [&>svg]:w-3.5">{n.icon}</span>}
      <span className="font-semibold text-ink-2">{n.label}</span>
    </nav>
  );
}

export const PORTAL_NAV = NAV;
