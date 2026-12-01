"use client";

import { useStore } from "@/lib/store";
import { deployedWithoutServer, serverConfigured } from "@/lib/server/client";

import Link from "next/link";
import { type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes, forwardRef, useEffect, useRef, useState } from "react";
import { ChevronRight, CircleHelp } from "lucide-react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/* ---------- Button ---------- */
type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent" | "outline";
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
  full?: boolean;
}
const variantCls: Record<Variant, string> = {
  primary: "lift bg-primary text-white hover:brightness-110 border border-transparent",
  accent: "lift bg-accent text-accent-ink hover:brightness-105 border border-transparent",
  secondary: "bg-surface-2 text-ink hover:bg-line border border-transparent",
  outline: "bg-surface text-ink border border-line-2 hover:bg-surface-2",
  ghost: "bg-transparent text-ink-2 hover:bg-surface-2 border border-transparent",
  danger: "lift bg-error text-white hover:brightness-110 border border-transparent",
};
const sizeCls = { sm: "h-9 px-3 text-[0.8rem] gap-1.5", md: "h-11 px-4 text-[0.9rem] gap-2", lg: "h-13 px-6 text-[1rem] gap-2" };
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = "primary", size = "md", icon, full, className, children, ...rest }, ref) {
  return (
    <button ref={ref} className={cx("pressable inline-flex items-center justify-center rounded-[var(--radius-btn)] font-semibold whitespace-nowrap transition-colors disabled:opacity-50 disabled:pointer-events-none", variantCls[variant], sizeCls[size], full && "w-full", className)} {...rest}>
      {icon}
      {children}
    </button>
  );
});

export function LinkButton({ href, variant = "outline", size = "md", icon, className, children }: { href: string; variant?: Variant; size?: "sm" | "md" | "lg"; icon?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={cx("pressable inline-flex items-center justify-center rounded-[var(--radius-btn)] font-semibold whitespace-nowrap transition-colors", variantCls[variant], sizeCls[size], className)}>
      {icon}
      {children}
    </Link>
  );
}

/* ---------- Badge ---------- */
export type Tone = "neutral" | "success" | "warning" | "error" | "info" | "accent";
const toneCls: Record<Tone, string> = {
  neutral: "bg-surface-2 text-ink-2",
  success: "bg-success-bg text-success",
  warning: "bg-warning-bg text-warning",
  error: "bg-error-bg text-error",
  info: "bg-info-bg text-info",
  accent: "bg-soft text-accent",
};
export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    // max-w-full + 말줄임: 글자 크기를 키운 좁은 화면에서 라벨이 길면 배지가 화면을 밀어낸다.
    // 라벨이 잘리는 것보다 페이지가 가로로 스크롤되는 쪽이 더 나쁘다.
    <span className={cx("badge inline-flex max-w-full items-center gap-1.5 overflow-hidden text-ellipsis rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold whitespace-nowrap leading-5", toneCls[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function NextBadge({ tone = "ink" }: { tone?: "ink" | "shell" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-md border border-dashed px-1.5 py-0.5 text-[0.65rem] font-bold tracking-wide",
        tone === "shell" ? "border-white/25 text-shell-text-3" : "border-line-2 text-ink-3",
      )}
    >
      NEXT
    </span>
  );
}
export function DemoBadge({ className, compact }: { className?: string; compact?: boolean }) {
  // compact: 휴대폰 상단처럼 좁은 곳 — 480px 미만에서는 짧은 말로(검색·글자 크기 버튼과 겹치지 않게)
  const label = (full: string, short: string) => (compact ? <><span className="min-[480px]:hidden">{short}</span><span className="hidden min-[480px]:inline">{full}</span></> : full);
  // 운영 모드에서는 "DEMO DATA"가 거짓말이 된다. 배지도 같이 바뀐다.
  // 서버가 붙은 앱은 로그인 전(아직 운영 표시가 켜지기 전)에도 데모가 아니다.
  const live = useStore((s) => s.settings.liveMode);
  const onServer = useStore((s) => s.serverMode || (s.hydrated && serverConfigured()));
  const hydrated = useStore((s) => s.hydrated);
  if (!hydrated) return null;
  if (onServer) return <span className={cx("inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-success-bg px-1.5 py-0.5 text-[0.65rem] font-bold tracking-wide text-success", className)}>서버 운영</span>;
  // 인터넷에 올린 사이트인데 서버가 없다 — "운영"(초록)이라고 하면 다른 기기에서도 보이는 줄 안다
  if (live && deployedWithoutServer()) return <span className={cx("inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-warning-bg px-1.5 py-0.5 text-[0.65rem] font-bold tracking-wide text-warning", className)} title="서버 미연결 — 입력한 내용은 이 기기 브라우저에만 저장됩니다">{label("이 기기에만 저장", "이 기기만")}</span>;
  if (live) return <span className={cx("inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-success-bg px-1.5 py-0.5 text-[0.65rem] font-bold tracking-wide text-success", className)}>운영</span>;
  return <span className={cx("inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-warning-bg px-1.5 py-0.5 text-[0.65rem] font-bold tracking-wide text-warning", className)}>{label("DEMO DATA", "DEMO")}</span>;
}
/** AI 설명 버튼(실행 안 함) — 회색 물음표. 실제로 작동하는 AI 버튼은 components/ai/AiAction 의 보라색 버튼이다 */
export function AiReadyBadge({ onClick, label = "AI 설명" }: { onClick?: () => void; label?: string }) {
  return (
    // 폰에서는 아이콘만 — 카드 제목 옆에 글자까지 두면 제목이 세 줄로 쪼개진다.
    // 아이콘만 남으면 폭이 33px 이라 손가락 기준(36px)에 못 미친다 → 폰에서만 최소 폭을 준다
    <button type="button" onClick={onClick} aria-label={label} title={label} className="pressable inline-flex min-h-9 min-w-9 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-line-2 bg-surface px-2 py-0.5 text-[0.7rem] font-bold tracking-wide text-ink-2 hover:bg-surface-2 md:min-h-0 md:min-w-0">
      <CircleHelp size={12} className="text-ink-3" /> <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

/* ---------- Card & KPI ---------- */
export function Card({ children, className, hover, onClick, id, "data-testid": testId }: { children: ReactNode; className?: string; hover?: boolean; onClick?: () => void; id?: string; "data-testid"?: string }) {
  return (
    <div id={id} data-testid={testId} onClick={onClick} className={cx("card", hover && "card-hover", onClick && "cursor-pointer", className)}>
      {children}
    </div>
  );
}

export function KpiCard({ label, value, sub, tone, href, icon, id, accentValue }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone; href?: string; icon?: ReactNode; id?: string; accentValue?: boolean }) {
  const inner = (
    <div className="kpi flex h-full flex-col justify-between gap-2 p-5">
      <div className="flex items-center justify-between">
        <span className="text-[0.85rem] font-semibold text-ink-2">{label}</span>
        {icon && <span className="hover-pop flex items-center">{icon}</span>}
      </div>
      <div>
        <div className={cx("kpi-value tnum text-[2.1rem] font-bold leading-none", accentValue ? "text-accent" : tone === "error" ? "text-error" : "text-ink")}>
          {typeof value === "number" ? <CountUp value={value} /> : value}
        </div>
        {sub && <div className="mt-2 text-[0.85rem] text-ink-2">{sub}</div>}
      </div>
    </div>
  );
  if (href)
    return (
      <Link id={id} href={href} className="card card-hover block h-full">
        {inner}
      </Link>
    );
  return (
    <div id={id} className="card h-full">
      {inner}
    </div>
  );
}

export function IconTile({ color, children, size = 40 }: { color: string; children: ReactNode; size?: number }) {
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-xl" style={{ width: size, height: size, background: `color-mix(in srgb, ${color} 13%, white)`, color }}>
      {children}
    </span>
  );
}

/* ---------- Page header ---------- */
export function PageHeader({ title, desc, actions, badge, id, icon }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode; badge?: ReactNode; id?: string; /** 제목 왼쪽 작은 그림(고객 화면) */ icon?: ReactNode }) {
  const head = (
    <div className={icon ? "min-w-0" : undefined}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h1 className="text-[1.75rem] font-bold md:text-[2rem]">{title}</h1>
        {badge}
      </div>
      {desc && <p className="ph-desc mt-1 text-[0.95rem] text-ink-2">{desc}</p>}
    </div>
  );
  return (
    <div id={id} className="page-header mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      {icon ? <div className="flex min-w-0 items-start gap-3"><span className="mt-0.5 shrink-0">{icon}</span>{head}</div> : head}
      {actions && <div className="ph-actions flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("section-title mb-3 flex items-center justify-between gap-3", className)}>
      {/* 제목이 줄바꿈되더라도 오른쪽 버튼·배지는 한 줄을 지킨다 — 좁은 화면에서 "AI READY"가 세 줄로 찢어졌다 */}
      <h2 className="min-w-0 text-[1.15rem] font-bold">{children}</h2>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

/* ---------- Tabs ---------- */
export function Tabs<T extends string>({ tabs, value, onChange, id }: { tabs: { key: T; label: string; count?: number }[]; value: T; onChange: (k: T) => void; id?: string }) {
  return (
    <div id={id} className="hide-scrollbar -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1" role="tablist">
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <button key={t.key} role="tab" aria-selected={active} onClick={() => onChange(t.key)} className={cx("pressable relative -mb-px flex items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-[0.9rem] font-semibold transition-colors", active ? "text-ink" : "text-ink-3 hover:text-ink-2")}>
            {t.label}
            {t.count !== undefined && <span className={cx("tnum rounded-full px-1.5 text-[0.7rem]", active ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-3")}>{t.count}</span>}
            {active && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-accent" />}
          </button>
        );
      })}
    </div>
  );
}

export function SegmentedControl<T extends string>({ options, value, onChange, size = "md" }: { options: { key: T; label: ReactNode }[]; value: T; onChange: (k: T) => void; size?: "sm" | "md" }) {
  return (
    // seg / seg-btn / seg-on — 고객 화면(.portal-ui)에서만 알약 모양 필터로 바뀐다(globals.css). 내부 화면은 그대로
    <div className="seg hide-scrollbar inline-flex max-w-full overflow-x-auto rounded-[10px] bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          // 모바일에서 31px짜리 칩은 손가락으로 정확히 누르기 어렵다. 터치 기기에서만 40px로 키운다.
          className={cx(
            "seg-btn pressable flex items-center justify-center whitespace-nowrap rounded-lg font-semibold transition-colors",
            size === "sm" ? "min-h-8 px-2.5 text-[0.75rem] md:min-h-0 md:py-1" : "min-h-10 px-3.5 text-[0.85rem] md:min-h-0 md:py-1.5",
            o.key === value ? "seg-on bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink-2",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Empty / Skeleton ---------- */
/**
 * 목록이 길어지면 모바일에서 화면 몇 개를 그냥 스크롤하게 된다.
 * 처음에는 몇 개만 보여주고 나머지는 눌러서 펼친다.
 */
export function MoreButton({ hidden, open, onToggle }: { hidden: number; open: boolean; onToggle: () => void }) {
  if (hidden <= 0) return null;
  return (
    <button
      onClick={onToggle}
      className="pressable mt-2 flex w-full items-center justify-center gap-1 rounded-xl border border-line px-4 py-2.5 text-[0.85rem] font-semibold text-ink-2 transition-colors hover:bg-surface-2"
    >
      {open ? "접기" : `${hidden}개 더 보기`}
      <ChevronRight size={14} className={cx("transition-transform", open ? "-rotate-90" : "rotate-90")} />
    </button>
  );
}

export function EmptyState({ icon, title, desc, action }: { icon?: ReactNode; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon && <div className="mb-1 text-ink-3">{icon}</div>}
      <div className="text-[1rem] font-semibold">{title}</div>
      {desc && <div className="max-w-md text-[0.9rem] text-ink-2">{desc}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}

/* ---------- Forms ---------- */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx("field-input h-11 w-full rounded-[10px] border border-line-2 bg-surface px-3.5 text-[0.95rem] text-ink placeholder:text-ink-3 focus:border-accent", className)} {...rest} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx("field-input min-h-28 w-full rounded-[10px] border border-line-2 bg-surface px-3.5 py-2.5 text-[0.95rem] text-ink placeholder:text-ink-3 focus:border-accent", className)} {...rest} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx("field-input h-11 w-full rounded-[10px] border border-line-2 bg-surface px-3 text-[0.95rem] text-ink focus:border-accent", className)} {...rest}>
      {children}
    </select>
  );
});
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[0.85rem] font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.78rem] text-ink-3">{hint}</span>}
    </label>
  );
}

/* ---------- Misc ---------- */
export function Avatar({ name, size = 36, className }: { name: string; size?: number; className?: string }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center justify-center rounded-full bg-primary font-bold text-white", className)} style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {name.slice(0, 1)}
    </span>
  );
}

/**
 * 숫자가 바뀔 때 짧게 세어 올린다. 값이 변했다는 걸 눈으로 잡게 하는 용도라
 * 260ms 안에 끝내고, 모션을 끈 사용자에게는 첫 프레임에 바로 최종값이 된다.
 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value) return;
    const reduce = typeof document !== "undefined" && document.documentElement.dataset.motion === "reduce";
    const dur = reduce ? 0 : 260;
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = dur === 0 ? 1 : Math.min(1, (t - start) / dur);
      setShown(Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={className}>{shown}</span>;
}

export function Progress({ value, className, height = 10 }: { value: number; className?: string; height?: number }) {
  return (
    <div className={cx("progress", className)} style={{ height }}>
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function RowLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cx("card card-hover flex items-center justify-between gap-3 p-4", className)}>
      <div className="min-w-0 flex-1">{children}</div>
      <ChevronRight size={18} className="shrink-0 text-ink-3" />
    </Link>
  );
}

export function Stat({ label, value, className }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="text-[0.78rem] font-semibold text-ink-3">{label}</div>
      <div className="mt-0.5 text-[0.95rem] font-semibold text-ink">{value}</div>
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cx("border-line", className)} />;
}
