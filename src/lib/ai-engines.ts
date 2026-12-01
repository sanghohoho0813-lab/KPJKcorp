import type { Consultation, DocumentRequest, Inquiry, Project, ResultFile, Schedule, Task } from "./types";
import { followItems, type FollowItem } from "./consult-followups";
import { daysBetween, daysLate, fmtDate, fmtDateTime, relativeDay } from "./format";
import { CUSTOMER_STEPS, stageToCustomerStep } from "./stages";

/**
 * AI 버튼 뒤의 판단 엔진 — 지금은 전부 규칙 기반이다 (외부 AI 미연결 · 외부 전송 없음).
 * 모든 함수는 순수 함수다: 같은 기록이면 같은 결과가 나오고, 저장 · 발송은 화면에서 사람이 누를 때만 일어난다.
 * 기록이 모자라면 지어내지 않고 insufficient 에 "무엇이 더 있어야 하는지"만 적는다.
 * 나중에 LLM 을 붙여도 이 결과 형태(AiResult)는 그대로 두고 문장만 바꾼다.
 */
export interface AiSection {
  title: string;
  items: string[];
  /** warn = 놓치면 안 되는 것(기한 지남 · 안 만듦) · ok = 끝난 것 */
  tone?: "warn" | "ok";
}
export interface AiResult {
  /** 판단할 기록이 모자람 — 이때는 headline 과 이 문장만 보여 준다 */
  insufficient?: string;
  headline: string;
  /** 근거 — 무엇을 보고 이렇게 판단했나 */
  reasons: string[];
  sections: AiSection[];
  /** 확인 필요 — 자동으로 확정하지 않는 것 */
  checks: string[];
  /** 편집해서 쓰는 문구 (회신 · 연락) */
  draft?: string;
}

const OPEN_DOC = new Set(["requested", "revision"]);
const RECEIVED_DOC = new Set(["submitted", "reviewing"]);
const norm = (s: string) => s.replace(/\s+/g, "");
const clean = (s: string) => s.replace(/^\s*(?:[-·•*▪]|\d+[.)])\s*/, "").replace(/[\s.。!]+$/, "").trim();

/* ───────────────────────── 1. AI 상담 정리 — 메모 → 구조화 요약 ───────────────────────── */

/** 문장 나누기 — 줄바꿈 · 마침표 · 글머리표. 뒤를 보는 정규식은 쓰지 않는다(구형 iOS 사파리에서 화면 전체가 멈춘다) */
export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .replace(/([.!?。])(\s+|$)/g, "$1\n")
    .replace(/\s*;\s*/g, "\n")
    .split(/\n+/)
    .map(clean)
    .filter((s) => /[가-힣A-Za-z]/.test(s) && s.replace(/\s/g, "").length >= 3);
}

/** 컨설팅에서 자주 오가는 자료 이름 — 긴 이름을 먼저 찾는다(표준재무제표가 재무제표로 잘리지 않게) */
const DOC_TERMS = [
  "4대보험 가입자 명부", "고용보험 가입자 명부", "가입자 명부", "원천징수이행상황신고서", "부가가치세 과세표준증명", "부가세 과세표준증명", "부가세 신고서",
  "지방세 납세증명서", "국세 완납증명서", "납세증명서", "표준재무제표", "세무조정계산서", "재무제표", "결산서",
  "법인등기부등본", "등기부등본", "사업자등록증", "주주명부", "정관", "임대차계약서", "공장등록증", "통장 사본",
  "근로계약서", "급여대장", "임금대장", "연구노트", "연구원 명단", "연구개발 계획서", "학위증명서", "경력증명서", "재직증명서",
  "벤처기업확인서", "연구소 인정서", "특허 등록증", "인증서", "사업계획서", "회사 소개서", "조직도", "견적서", "매출 자료", "신용평가",
].sort((a, b) => norm(b).length - norm(a).length);
const termRe = (t: string) => new RegExp(norm(t).split("").map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*"));

/** 문장 속 자료 이름 — "최근 3년 재무제표"처럼 앞의 기간까지 함께 */
export function findDocs(sentence: string): string[] {
  const out: string[] = [];
  const taken: string[] = [];
  for (const t of DOC_TERMS) {
    if (taken.some((x) => x.includes(norm(t)))) continue;
    const m = termRe(t).exec(sentence);
    if (!m) continue;
    taken.push(norm(t));
    const before = sentence.slice(0, m.index);
    const period = /(최근\s*\d+\s*(?:개년|년)(?:치|간|분)?\s*)$/.exec(before)?.[1] ?? "";
    out.push(`${period}${m[0]}`.replace(/\s+/g, " ").trim());
  }
  return out;
}

const RE_PROMISE = /(드리기로|드릴\s*예정|드리겠|해\s*드리|보내\s*드리|전달(?:하기로|드리|할\s*예정|예정)|송부(?:하기로|드리|예정)|공유(?:하기로|드리|예정)|회신(?:하기로|드리|예정)|안내(?:하기로|드리|예정)|약속)/;
const RE_WE_WILL = /(하기로\s*(?:함|했|하였|함\.|약속)|할\s*예정)/;
const RE_CLIENT_SIDE = /(주시기로|주기로|보내\s*주|받기로|제출(?:하기로|예정|요청|필요|해\s*주)|고객이|대표님이|대표가|회사에서)/;
const RE_REQUIRE = /(원하|원함|원해|희망|바라|바람|요구|궁금|문의|알고\s*싶|하고\s*싶|필요하다고|고민|걱정|우려|관심)/;
const RE_NEXT = /(다음\s*(?:주|달|번|미팅|상담|방문)|차주|익주|까지|일정|미팅|방문|통화|연락|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\/\d{1,2}|[월화수목금]요일|내일|모레)/;
const RE_CHECK = /(\?|확인\s*(?:필요|해야|요망)|미정|모르|불확실|애매|추후\s*(?:결정|확인)|검토\s*필요|여부)/;

export interface ConsultDigest extends AiResult {
  summary: Consultation["summary"];
}

export function consultDigest(notes: string): ConsultDigest {
  const empty = { core: [], requirements: [], promises: [], documents: [], nextAction: "" };
  const sentences = splitSentences(notes);
  if (norm(notes).length < 15 || sentences.length === 0) {
    return { insufficient: "상담 내용이 짧아 정리할 수 없습니다. 들은 내용을 두세 문장 이상 적은 뒤 다시 눌러 주세요.", headline: "정리할 내용이 부족합니다", reasons: [], sections: [], checks: [], summary: empty };
  }
  const core: string[] = [], requirements: string[] = [], promises: string[] = [], documents: string[] = [], checks: string[] = [];
  const nextCandidates: { s: string; rank: number }[] = [];
  const push = (xs: string[], v: string) => { if (!xs.some((x) => norm(x) === norm(v))) xs.push(v); };

  for (const s of sentences) {
    const docs = findDocs(s);
    const clientSide = RE_CLIENT_SIDE.test(s);
    const promise = RE_PROMISE.test(s) || (RE_WE_WILL.test(s) && !clientSide);
    const require = !promise && RE_REQUIRE.test(s);
    const next = RE_NEXT.test(s);
    for (const d of docs) push(documents, d);
    if (promise) push(promises, s);
    if (require) push(requirements, s);
    const isCheck = RE_CHECK.test(s);
    if (isCheck) push(checks, s);
    if (promise && next) nextCandidates.push({ s, rank: 0 });
    else if (next && !require) nextCandidates.push({ s, rank: 1 });
    else if (promise) nextCandidates.push({ s, rank: 2 });
    // 핵심 = 약속 · 요구 · 자료만 있는 문장 · 확인 필요 문장을 뺀 나머지 사실 (한 문장이 두 칸에 겹치지 않게)
    const docOnly = docs.length > 0 && norm(s).length <= norm(docs.join("")).length + 14;
    if (!promise && !require && !docOnly && !isCheck && core.length < 3) push(core, s);
  }
  if (core.length === 0) core.push(sentences[0]);
  nextCandidates.sort((a, b) => a.rank - b.rank);
  const nextAction = nextCandidates[0]?.s ?? (documents.length ? `요청 자료 ${documents.length}건 제출 안내` : "");
  if (!nextAction) checks.push("다음에 할 일로 보이는 문장을 찾지 못했습니다 — 다음 Action은 직접 적어 주세요");
  if (!promises.length && !documents.length && !requirements.length) checks.push("약속 · 자료 · 요구사항으로 보이는 문장을 찾지 못했습니다 — 메모를 직접 확인해 주세요");

  const reasons = [
    `상담 메모 ${sentences.length}문장을 읽었습니다`,
    promises.length ? `약속으로 보이는 표현 ${promises.length}곳 ('드리기로' · '전달 예정' 같은 말)` : "",
    documents.length ? `자료 이름 ${documents.length}개 (자주 쓰는 자료 목록과 대조)` : "",
    requirements.length ? `고객이 원하는 것으로 보이는 표현 ${requirements.length}곳 ('원함' · '궁금' 같은 말)` : "",
  ].filter(Boolean);
  const sections: AiSection[] = [
    { title: "핵심 내용", items: core },
    { title: "고객 요구사항", items: requirements },
    { title: "우리가 약속한 것", items: promises },
    { title: "필요 자료", items: documents },
    { title: "다음 Action", items: nextAction ? [nextAction] : [] },
  ].filter((x) => x.items.length > 0);
  return {
    headline: `요약 칸 ${sections.length}곳에 넣을 내용을 찾았습니다`,
    reasons,
    sections,
    checks: checks.slice(0, 4),
    summary: { core, requirements, promises, documents, nextAction },
  };
}

/** 이미 적은 요약에 정리 결과를 더한다 — 지우지 않고, 같은 줄은 두 번 넣지 않는다. 다음 Action 은 비어 있을 때만 채운다 */
export function mergeSummary(cur: Consultation["summary"], add: Consultation["summary"]): Consultation["summary"] & { added: number } {
  let added = 0;
  const merge = (a: string[], b: string[]) => { const out = [...a]; for (const x of b) if (!out.some((y) => norm(y) === norm(x))) { out.push(x); added++; } return out; };
  const core = merge(cur.core, add.core), requirements = merge(cur.requirements, add.requirements), promises = merge(cur.promises, add.promises), documents = merge(cur.documents, add.documents);
  let nextAction = cur.nextAction;
  if (!cur.nextAction.trim() && add.nextAction) { nextAction = add.nextAction; added++; }
  return { core, requirements, promises, documents, nextAction, added };
}

/* ───────────────────────── 2. AI 상담 점검 — 정한 것이 실제로 처리됐나 ───────────────────────── */

export interface ConsultCheck extends AiResult {
  /** 아직 업무 · 자료 요청으로 만들지 않은 것 — 화면에서 바로 만들 수 있다 */
  missing: FollowItem[];
}

export function consultCheck(cs: Consultation, ctx: { tasks: Pick<Task, "ruleKey" | "status" | "dueDate">[]; docRequests: Pick<DocumentRequest, "companyId" | "name" | "status" | "dueDate">[]; now: Date }): ConsultCheck {
  const nowIso = ctx.now.toISOString();
  const ago = Math.max(0, daysBetween(cs.date, nowIso));
  const s = cs.summary;
  const hasSummary = !!(s.nextAction.trim() || s.promises.length || s.documents.length || s.core.length || s.requirements.length);
  if (!hasSummary) {
    if (norm(cs.notes).length < 15) return { insufficient: "이 상담에는 메모도 요약도 거의 없습니다. 상담 기록을 수정해 내용을 적으면 점검할 수 있습니다.", headline: "점검할 내용이 없습니다", reasons: [], sections: [], checks: [], missing: [] };
    const d = consultDigest(cs.notes);
    return { ...d, headline: "요약 칸이 비어 있어 메모에서 찾은 항목을 보여 드립니다", checks: ["저장된 요약이 아닙니다 — 상담 기록 수정 화면의 'AI 상담 정리'로 요약 칸에 넣어 두면 업무로 이어집니다", ...d.checks].slice(0, 4), missing: [] };
  }
  const items = followItems(s, cs.id, { tasks: ctx.tasks, docRequests: ctx.docRequests, companyId: cs.companyId });
  const taskOf = (it: FollowItem) => ctx.tasks.find((t) => t.ruleKey === it.key);
  const docOf = (it: FollowItem) => ctx.docRequests.filter((d) => d.companyId === cs.companyId && norm(d.name) === norm(it.text)).sort((a, b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0))[0];
  const missing: FollowItem[] = [];
  let late = 0, finished = 0;
  const line = (it: FollowItem): string => {
    if (it.kind === "doc") {
      const d = docOf(it);
      if (!d) { missing.push(it); return `${it.text} — 아직 자료 요청을 안 했습니다`; }
      if (d.status === "done") { finished++; return `${it.text} — 받았습니다`; }
      if (RECEIVED_DOC.has(d.status)) { finished++; return `${it.text} — 받아서 검토 중`; }
      if (d.status === "planned") return `${it.text} — 요청 예정 (아직 고객에게 보내지 않음)`;
      if (daysLate(d.dueDate, nowIso) > 0) { late++; return `${it.text} — 요청 중 · 기한 ${daysLate(d.dueDate, nowIso)}일 지남`; }
      return `${it.text} — ${d.status === "revision" ? "보완 요청 중" : "요청 중"} · 기한 ${relativeDay(d.dueDate, ctx.now)}`;
    }
    const t = taskOf(it);
    if (!t) { missing.push(it); return `${it.text} — 아직 업무로 만들지 않았습니다`; }
    if (t.status === "done") { finished++; return `${it.text} — 완료`; }
    if (daysLate(t.dueDate, nowIso) > 0) { late++; return `${it.text} — 업무 기한 ${daysLate(t.dueDate, nowIso)}일 지남`; }
    return `${it.text} — 업무 진행 중 · 기한 ${relativeDay(t.dueDate, ctx.now)}`;
  };
  const by = (k: FollowItem["kind"]) => items.filter((x) => x.kind === k).map(line);
  const nexts = by("next"), proms = by("promise"), docs = by("doc");
  const total = items.length;
  const sections: AiSection[] = ([
    { title: "다음 Action", items: nexts },
    { title: "우리가 약속한 것", items: proms },
    { title: "필요 자료", items: docs },
  ] as AiSection[]).filter((x) => x.items.length > 0).map((x): AiSection => ({ ...x, tone: x.items.some((l) => /안 했습니다|않았습니다|지남/.test(l)) ? "warn" : x.items.every((l) => /완료|받았습니다|검토 중/.test(l)) ? "ok" : undefined }));
  const headline = total === 0
    ? "이 상담에는 업무로 이어질 항목(다음 Action · 약속 · 자료)이 적혀 있지 않습니다"
    : missing.length
      ? `상담에서 정한 ${total}건 중 ${missing.length}건이 아직 업무 · 자료 요청으로 넘어가지 않았습니다`
      : late
        ? `상담에서 정한 ${total}건 중 ${late}건이 기한을 넘겼습니다`
        : finished === total ? `상담에서 정한 ${total}건이 모두 처리됐습니다` : `상담에서 정한 ${total}건이 모두 업무 · 자료 요청으로 이어져 진행 중입니다`;
  return {
    headline,
    reasons: [
      `상담일 ${fmtDate(cs.date)} (${ago === 0 ? "오늘" : `${ago}일 전`})`,
      `다음 Action ${nexts.length} · 약속 ${proms.length} · 자료 ${docs.length}건을 업무함 · 요청자료와 대조했습니다`,
    ],
    sections,
    checks: total === 0 ? ["상담 기록을 수정해 다음 Action · 약속 · 필요 자료를 적으면 저장할 때 업무로 만들 수 있습니다"] : [],
    missing,
  };
}

/* ───────────────────────── 3. AI 후속관리 추천 — 다음 연락 한 번에 챙길 것 ───────────────────────── */

export interface FollowupInput {
  now: Date;
  company: { id: string; name: string; contactName: string };
  consultantName: string;
  projects: Pick<Project, "id" | "name" | "stage" | "archived">[];
  docRequests: Pick<DocumentRequest, "id" | "name" | "status" | "dueDate" | "reviewNote">[];
  inquiries: Pick<Inquiry, "id" | "title" | "status" | "createdAt">[];
  schedules: Pick<Schedule, "id" | "title" | "start" | "visibleToClient">[];
  tasks: Pick<Task, "id" | "title" | "status" | "dueDate" | "ruleKey">[];
  consultations: Pick<Consultation, "id" | "date">[];
  /** 연락 공백 — useContactStatus 결과를 그대로 */
  contact: { days?: number; cycle: number; due: boolean; lastHow?: string; planned?: string };
}
export interface Followup extends AiResult {
  urgency: "today" | "soon" | "none";
  draft: string;
}

export function clientFollowup(x: FollowupInput): Followup {
  const nowIso = x.now.toISOString();
  // 상담 후속 업무 제목은 "회사명 약속: …" — 고객에게 보낼 문구에는 회사명 · 표지를 뗀다
  const stripName = (t: string) => t.replace(x.company.name, "").trim().replace(/^[-·:]\s*/, "").replace(/^약속:\s*/, "").trim();
  const active = x.projects.filter((p) => !p.archived && !["done", "aftercare"].includes(p.stage));
  const ask = x.docRequests.filter((d) => OPEN_DOC.has(d.status)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const askLate = ask.filter((d) => daysLate(d.dueDate, nowIso) > 0);
  const received = x.docRequests.filter((d) => RECEIVED_DOC.has(d.status));
  const openIq = x.inquiries.filter((i) => i.status === "open");
  const soon = x.schedules.filter((s) => s.visibleToClient && s.start >= nowIso && daysBetween(nowIso, s.start) <= 14).sort((a, b) => a.start.localeCompare(b.start));
  const promises = x.tasks.filter((t) => t.ruleKey?.includes(":promise:") && (t.status === "todo" || t.status === "doing"));
  const promiseLate = promises.filter((t) => daysLate(t.dueDate, nowIso) > 0);

  const hasRecord = x.projects.length + x.docRequests.length + x.inquiries.length + x.schedules.length + x.consultations.length > 0 || x.contact.days !== undefined;
  if (!hasRecord) {
    return { insufficient: "이 기업에는 아직 판단할 기록이 없습니다. 상담 기록 · 연락 기록 · 진행 업무가 생기면 다음 연락 추천이 만들어집니다.", headline: "추천할 근거가 없습니다", reasons: [], sections: [], checks: [], urgency: "none", draft: "" };
  }

  const askSoon = ask.filter((d) => { const l = daysLate(d.dueDate, nowIso); return l <= 0 && l >= -3; });
  const urgency: Followup["urgency"] = askLate.length || openIq.length || promiseLate.length || x.contact.due ? "today"
    : askSoon.length || soon.some((s) => daysBetween(nowIso, s.start) <= 3) || (x.contact.days !== undefined && x.contact.cycle - x.contact.days <= 3) ? "soon" : "none";

  const sections: AiSection[] = [
    { title: "먼저 답할 문의", items: openIq.map((i) => `${i.title} — 접수 ${relativeDay(i.createdAt, x.now)}`), tone: openIq.length ? "warn" as const : undefined },
    { title: "고객에게 요청할 자료", items: ask.map((d) => `${d.name} — ${daysLate(d.dueDate, nowIso) > 0 ? `기한 ${daysLate(d.dueDate, nowIso)}일 지남` : `기한 ${relativeDay(d.dueDate, x.now)}`}${d.status === "revision" ? " · 보완 요청" : ""}`), tone: askLate.length ? "warn" as const : undefined },
    { title: "우리가 한 약속", items: promises.map((t) => `${stripName(t.title)} — ${daysLate(t.dueDate, nowIso) > 0 ? `기한 ${daysLate(t.dueDate, nowIso)}일 지남` : `기한 ${relativeDay(t.dueDate, x.now)}`}`), tone: promiseLate.length ? "warn" as const : undefined },
    { title: "고객에게 알릴 것", items: [
      ...active.map((p) => `${p.name} — 현재 '${CUSTOMER_STEPS[stageToCustomerStep(p.stage)].label}' 단계`),
      ...received.map((d) => `${d.name} — 받아서 검토 중`),
      ...soon.slice(0, 3).map((s) => `${fmtDateTime(s.start)} ${s.title}`),
    ] },
  ].filter((s) => s.items.length > 0);
  const count = openIq.length + ask.length + promises.length;

  const reasons = [
    x.contact.days !== undefined ? `마지막 연락 ${x.contact.days === 0 ? "오늘" : `${x.contact.days}일 전`}${x.contact.lastHow ? ` · ${x.contact.lastHow}` : ""} (연락 기준 ${x.contact.cycle}일)` : "연락 기록이 아직 없습니다",
    openIq.length ? `답하지 않은 고객 문의 ${openIq.length}건` : "",
    ask.length ? `고객이 낼 자료 ${ask.length}건${askLate.length ? ` 중 ${askLate.length}건 기한 지남` : ""}` : "",
    promises.length ? `상담에서 약속한 일 중 끝나지 않은 것 ${promises.length}건${promiseLate.length ? ` (기한 지남 ${promiseLate.length})` : ""}` : "",
    x.contact.planned ? `${fmtDate(x.contact.planned)} 미팅 예정 — 그때 함께 챙길 수 있습니다` : "",
  ].filter(Boolean);

  const nextDue = x.contact.days !== undefined ? Math.max(0, x.contact.cycle - x.contact.days) : undefined;
  const headline = urgency === "today"
    ? `오늘 연락 권장 — 한 번에 챙길 것 ${count || sections.reduce((n, s) => n + s.items.length, 0)}건`
    : urgency === "soon"
      ? `이번 주 안에 연락 권장 — 챙길 것 ${sections.reduce((n, s) => n + s.items.length, 0)}건`
      : `급한 연락 없음${nextDue !== undefined ? ` — 다음 정기 연락까지 ${nextDue}일` : ""}`;

  // 연락 한 번에 보낼 묶음 문구 — 고객이 보는 말로만 (내부 단계 · 업무 이름 · 금액은 넣지 않는다)
  const L: string[] = [`안녕하세요 ${x.company.contactName || "대표"}님, KPJK ${x.consultantName}입니다.`, ""];
  L.push(x.contact.due ? `그동안 별고 없으셨는지요. ${x.company.name} 진행 건을 한 번에 정리해 안내드립니다.` : `${x.company.name} 진행 건을 한 번에 정리해 안내드립니다.`);
  if (active.length) { L.push("", "[진행 상황]"); for (const p of active) L.push(`- ${p.name}: 현재 '${CUSTOMER_STEPS[stageToCustomerStep(p.stage)].label}' 단계입니다.`); }
  if (ask.length) {
    L.push("", "[부탁드릴 자료]");
    for (const d of ask) L.push(`- ${d.name}${daysLate(d.dueDate, nowIso) > 0 ? " (기한이 지났습니다. 준비되시는 대로 부탁드립니다)" : ` (${fmtDate(d.dueDate)}까지)`}${d.status === "revision" && d.reviewNote ? ` — 보완: ${d.reviewNote}` : ""}`);
    L.push("  고객 포털 [요청자료]에서 바로 올리실 수 있습니다.");
  }
  if (received.length) { L.push("", "[받은 자료]"); for (const d of received) L.push(`- ${d.name}: 잘 받았고 검토 중입니다.`); }
  if (soon.length) { L.push("", "[예정 일정]"); for (const s of soon.slice(0, 3)) L.push(`- ${fmtDateTime(s.start)} ${s.title}`); }
  if (openIq.length) { L.push("", "[문의 주신 내용]"); for (const i of openIq) L.push(`- "${i.title}" — 확인해서 답변 드리겠습니다.`); }
  if (promises.length) { L.push("", "[저희가 준비 중인 것]"); for (const t of promises) L.push(`- ${stripName(t.title)}`); }
  L.push("", "궁금하신 점은 편하게 말씀해 주세요.", "감사합니다.");

  return {
    headline,
    reasons,
    sections,
    checks: [
      !active.length && !ask.length ? "진행 중인 업무가 없어 안부 위주의 문구입니다" : "",
      promises.length ? "'저희가 준비 중인 것'은 업무 제목입니다 — 고객에게 보여도 되는 말인지 확인하세요" : "",
    ].filter(Boolean),
    urgency,
    draft: L.join("\n"),
  };
}

/* ───────────────────────── 4. AI 회신 초안 — 문의 유형별로 실제 기록을 붙인다 ───────────────────────── */

export interface ReplyInput {
  now: Date;
  inquiry: Pick<Inquiry, "title" | "category" | "messages" | "projectId">;
  company: { name: string; contactName: string };
  consultantName: string;
  project?: Pick<Project, "name" | "stage">;
  docRequests: Pick<DocumentRequest, "name" | "status" | "dueDate" | "reviewNote">[];
  schedules: Pick<Schedule, "title" | "start" | "location" | "visibleToClient">[];
  results: Pick<ResultFile, "name" | "sharedAt">[];
}

export function inquiryReply(x: ReplyInput): AiResult & { draft: string } {
  const nowIso = x.now.toISOString();
  const lastClient = [...x.inquiry.messages].reverse().find((m) => m.authorRole === "client");
  const ask = x.docRequests.filter((d) => OPEN_DOC.has(d.status)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const received = x.docRequests.filter((d) => RECEIVED_DOC.has(d.status));
  const soon = x.schedules.filter((s) => s.visibleToClient && s.start >= nowIso).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 3);
  const step = x.project ? CUSTOMER_STEPS[stageToCustomerStep(x.project.stage)] : undefined;
  const reasons = [`문의 유형: ${x.inquiry.category}`];
  const checks: string[] = [];
  const body: string[] = [];

  const docLines = () => {
    for (const d of ask) body.push(`- ${d.name}: ${d.status === "revision" ? `보완이 필요합니다${d.reviewNote ? ` (${d.reviewNote})` : ""}` : "아직 받지 못했습니다"} · ${daysLate(d.dueDate, nowIso) > 0 ? "기한이 지났습니다" : `${fmtDate(d.dueDate)}까지`}`);
    for (const d of received) body.push(`- ${d.name}: 잘 받았고 검토 중입니다`);
  };
  switch (x.inquiry.category) {
    case "자료":
      reasons.push(`이 기업 요청 자료 ${ask.length + received.length}건의 상태를 확인했습니다`);
      if (ask.length + received.length) { body.push("현재 자료 진행 상황은 아래와 같습니다."); docLines(); if (ask.length) body.push("", "자료는 고객 포털 [요청자료]에서 바로 올리실 수 있습니다."); }
      else { body.push("현재 추가로 요청드린 자료는 없습니다."); checks.push("요청 중인 자료가 없습니다 — 문의 내용에 새 자료가 필요한지 확인하세요"); }
      break;
    case "일정":
      reasons.push(`고객에게 보이는 예정 일정 ${soon.length}건을 확인했습니다`);
      if (soon.length) { body.push("예정된 일정을 안내드립니다."); for (const s of soon) body.push(`- ${fmtDateTime(s.start)} ${s.title}${s.location ? ` (${s.location})` : ""}`); body.push("", "변경이 필요하시면 편하신 날짜를 말씀해 주세요."); }
      else { body.push("일정은 확정되는 대로 바로 안내드리겠습니다."); checks.push("고객에게 보이는 예정 일정이 없습니다 — 일정을 먼저 잡은 뒤 안내하는 것이 좋습니다"); }
      break;
    case "진행상황":
      if (x.project && step) {
        reasons.push(`프로젝트 단계(${step.label})와 남은 자료 ${ask.length}건 · 다음 일정을 확인했습니다`);
        body.push(`${x.project.name}은(는) 현재 '${step.label}' 단계입니다. ${step.desc}`);
        if (ask.length) body.push(`진행을 위해 ${ask.map((d) => `「${d.name}」`).join(", ")} 자료가 필요합니다. 고객 포털 [요청자료]에서 올려 주시면 바로 검토하겠습니다.`);
        if (soon[0]) body.push(`다음 일정은 ${fmtDateTime(soon[0].start)} ${soon[0].title}입니다.`);
        body.push("자세한 진행 상황은 고객 포털 [내 프로젝트]에서도 언제든 보실 수 있습니다.");
      } else { body.push("현재 진행 상황을 확인해 정리한 뒤 안내드리겠습니다."); checks.push("문의에 연결된 프로젝트가 없습니다 — 어느 건인지 확인하세요"); }
      break;
    case "결과물":
      reasons.push(`공유된 결과물 ${x.results.length}건을 확인했습니다`);
      if (x.results.length) { body.push("지금까지 전달드린 결과물은 아래와 같습니다."); for (const r of x.results.slice(0, 4)) body.push(`- ${r.name} (${fmtDate(r.sharedAt)} 공유)`); body.push("", "고객 포털 [결과물]에서 내려받으실 수 있습니다."); }
      else { body.push("결과물은 정리되는 대로 고객 포털 [결과물]에 올리고 바로 알려 드리겠습니다."); checks.push("아직 공유한 결과물이 없습니다 — 전달 예정일을 함께 알려 주면 좋습니다"); }
      break;
    default:
      body.push("말씀하신 내용을 확인하고 있으며, 정리되는 대로 자세히 안내드리겠습니다.");
      checks.push("문의 유형이 '기타'라 붙일 기록을 찾지 않았습니다 — 답변 내용을 직접 보완하세요");
  }
  if (lastClient) reasons.push(`고객의 마지막 메시지(${fmtDateTime(lastClient.createdAt)})를 기준으로 했습니다`);

  const draft = [
    `안녕하세요 ${x.company.contactName || "대표"}님, KPJK ${x.consultantName}입니다.`,
    "",
    `문의주신 "${x.inquiry.title}" 관련하여 안내드립니다.`,
    "",
    ...body,
    "",
    "추가로 궁금하신 점이 있으시면 언제든 말씀해 주세요.",
    "감사합니다.",
  ].join("\n");
  return { headline: checks.length ? "초안을 만들었습니다 — 확인할 점이 있습니다" : "실제 기록으로 초안을 만들었습니다", reasons, sections: [], checks, draft };
}
