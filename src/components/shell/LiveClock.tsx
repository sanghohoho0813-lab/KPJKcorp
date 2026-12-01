"use client";

import { useNow } from "@/lib/hooks";
import { fmtClock, fmtHeaderDate } from "@/lib/format";

/**
 * 머리줄 시계 — 연·월·일·요일·시·분·초(한국 시간), 1초마다 갱신(기준서 v5.2 §3).
 * - compact: 두 줄(날짜 / 시각) — PC 머리줄 · 430px 이상 휴대폰 머리줄
 * - bar: 한 줄 — 430px 보다 좁은 휴대폰에서 머리줄 둘째 줄
 * 화면 읽기 프로그램이 매초 읽지 않도록 live 영역을 쓰지 않는다.
 */
export function LiveClock({ compact, bar, className }: { compact?: boolean; bar?: boolean; className?: string }) {
  const now = useNow(1000);
  if (!now) return <span className={className} style={{ minWidth: bar ? 150 : compact ? 98 : 200 }} />;
  if (bar)
    return (
      <span data-testid="header-clock" className={`tnum inline-flex items-baseline gap-1.5 whitespace-nowrap ${className ?? ""}`}>
        <span className="text-[0.74rem] font-semibold opacity-80">{fmtHeaderDate(now)}</span>
        <span className="text-[0.8rem] font-bold">{fmtClock(now)}</span>
      </span>
    );
  if (compact)
    return (
      <span data-testid="header-clock" className={`tnum flex flex-col items-end whitespace-nowrap leading-tight ${className ?? ""}`}>
        <span className="text-[0.7rem] font-semibold opacity-80">{fmtHeaderDate(now)}</span>
        <span className="text-[0.85rem] font-bold">{fmtClock(now)}</span>
      </span>
    );
  return (
    <span data-testid="header-clock" className={`tnum flex items-baseline gap-2 whitespace-nowrap ${className ?? ""}`}>
      <span className="text-[0.8rem] font-semibold opacity-80">{fmtHeaderDate(now)}</span>
      <span className="text-[0.95rem] font-bold">{fmtClock(now)}</span>
    </span>
  );
}
