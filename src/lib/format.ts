// Dates are created and displayed in the browser's local timezone (KST for KPJK users).
// Seed data uses local setHours(), so formatting must also stay local to keep them consistent.

export function nowIso() {
  return new Date().toISOString();
}

export function addDays(base: Date, days: number, hour?: number, minute = 0) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  if (hour !== undefined) d.setHours(hour, minute, 0, 0);
  return d;
}

export function iso(d: Date) {
  return d.toISOString();
}

export function dateOnly(isoStr: string) {
  return isoStr.slice(0, 10);
}

export function fmtDate(isoStr?: string, opts: { weekday?: boolean; year?: boolean } = {}) {
  if (!isoStr) return "-";
  const d = new Date(isoStr);
  return new Intl.DateTimeFormat("ko-KR", {
    year: opts.year ? "numeric" : undefined,
    month: "long",
    day: "numeric",
    weekday: opts.weekday ? "short" : undefined,
  }).format(d);
}

export function fmtDateShort(isoStr?: string) {
  if (!isoStr) return "-";
  const d = new Date(isoStr);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${m}.${String(day).padStart(2, "0")}`;
}

export function fmtDateTime(isoStr?: string) {
  if (!isoStr) return "-";
  const d = new Date(isoStr);
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function fmtTime(isoStr?: string) {
  if (!isoStr) return "-";
  return new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(isoStr));
}

export function fmtFull(d: Date) {
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(d);
}

/** 한국 시간(Asia/Seoul) 조각 — 기기 시간대와 상관없이 머리줄 시계는 한국 기준(기준서 v5.2 §3). 자정은 24:00 이 아니라 00:00(h23) */
const KST_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const WEEKDAY_KO: Record<string, string> = { Sun: "일", Mon: "월", Tue: "화", Wed: "수", Thu: "목", Fri: "금", Sat: "토" };
export function kstParts(d: Date) {
  const get = (t: Intl.DateTimeFormatPartTypes) => KST_PARTS.formatToParts(d).find((p) => p.type === t)?.value ?? "";
  return { y: get("year"), m: get("month"), d: get("day"), w: WEEKDAY_KO[get("weekday")] ?? "", hh: get("hour"), mm: get("minute"), ss: get("second") };
}
/** 머리줄 날짜 — 2026.12.01 (화) */
export function fmtHeaderDate(d: Date) {
  const p = kstParts(d);
  return `${p.y}.${p.m}.${p.d} (${p.w})`;
}

export function fmtClock(d: Date) {
  const p = kstParts(d);
  return `${p.hh}:${p.mm}:${p.ss}`;
}

export function fmtCompact(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const w = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
  return `${y}.${m}.${day} (${w})`;
}

export function fmtMobileDate(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const w = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
  return `${m}.${day} ${w}`;
}

export function relativeDay(isoStr: string, now = new Date()) {
  const target = new Date(isoStr);
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const b = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const diff = Math.round((b.getTime() - a.getTime()) / 86400000);
  if (diff === 0) return "오늘";
  if (diff === 1) return "내일";
  if (diff === -1) return "어제";
  if (diff > 1) return `${diff}일 후`;
  return `${-diff}일 지남`;
}

/**
 * 업무 기한이 달력으로 며칠 지났는지 — 오늘 0, 어제 1, 내일 -1. 시각은 보지 않는다.
 * daysBetween(시간차 반올림)으로 "오늘까지"를 가리면 새벽에는 오늘 18시 업무가 빠지고, 밤에는 오늘 아침 업무가 "기한 지남"이 된다.
 */
export function daysLate(dueIso: string, now: Date | string = new Date()): number {
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.round((day(typeof now === "string" ? new Date(now) : now) - day(new Date(dueIso))) / 864e5);
}

export function daysBetween(aIso: string, bIso: string) {
  return Math.round((new Date(bIso).getTime() - new Date(aIso).getTime()) / 86400000);
}

export function isSameDay(aIso: string, d: Date) {
  const a = new Date(aIso);
  return a.getFullYear() === d.getFullYear() && a.getMonth() === d.getMonth() && a.getDate() === d.getDate();
}

export function isPast(isoStr: string, now = new Date()) {
  return new Date(isoStr).getTime() < now.getTime();
}

export function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function fmtRelative(isoStr: string, now = new Date()) {
  const diff = now.getTime() - new Date(isoStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}일 전`;
  return fmtDate(isoStr);
}

export function uid(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

/** 12,000,000 → "1,200만원". 금액은 항상 만원 단위로 읽는다. */
export function fmtWon(n: number) {
  if (!Number.isFinite(n)) return "-";
  if (n >= 100000000) {
    const eok = n / 100000000;
    return `${eok % 1 === 0 ? eok : eok.toFixed(1)}억원`;
  }
  if (n >= 10000) return `${Math.round(n / 10000).toLocaleString("ko-KR")}만원`;
  return `${n.toLocaleString("ko-KR")}원`;
}

/** 달력에 실제로 있는 날짜인가 (2월 30일·4월 31일·평년 2월 29일은 아니다) */
export function isRealDate(y: number, mo: number, d: number): boolean {
  if (!Number.isInteger(y) || !Number.isInteger(mo) || !Number.isInteger(d)) return false;
  if (y < 1800 || y > 2300 || mo < 1 || mo > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, mo, 0)).getUTCDate();
}
/** "YYYY-MM-DD" 가 실제 날짜인가 */
export function isRealYmd(v: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return !!m && isRealDate(Number(m[1]), Number(m[2]), Number(m[3]));
}
