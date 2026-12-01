// AI 버튼 뒤의 규칙 엔진 — 상담 정리 · 상담 점검 · 후속관리 추천 · 회신 초안. 시험용 값은 지어낸 것.
import { readFileSync } from "node:fs";
import { clientFollowup, consultCheck, consultDigest, findDocs, inquiryReply, mergeSummary, splitSentences } from "../../src/lib/ai-engines";
import { AI_ACTIONS, AI_MODE_LABEL } from "../../src/lib/ai-actions";
import { followKey } from "../../src/lib/consult-followups";
import type { Consultation, Message } from "../../src/lib/types";
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? "OK  " : "FAIL") + " " + m); if (!c) fail++; };
const now = new Date("2026-12-01T10:00:00+09:00");
const day = (n: number, h = 18) => { const d = new Date(now); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d.toISOString(); };

// ── 문장 나누기 · 자료 이름
const ss = splitSentences("1. 원가 구조 논의\n- 매출 3.5억 수준. 승계 고민 중입니다; 자료는 다음 주");
ok(ss.length === 4 && ss[0] === "원가 구조 논의" && ss[1] === "매출 3.5억 수준", `줄 · 마침표 · 세미콜론으로 나누고 번호 · 글머리표는 뗌, 3.5억은 안 쪼갬 (${JSON.stringify(ss)})`);
ok(JSON.stringify(findDocs("최근 3년 재무제표와 주주명부를 보내주시기로 함")) === JSON.stringify(["최근 3년 재무제표", "주주명부"]), "자료 이름: 기간까지 함께 · 두 개");
ok(JSON.stringify(findDocs("표준재무제표 제출")) === JSON.stringify(["표준재무제표"]), "긴 이름 우선 — 표준재무제표가 재무제표로 두 번 안 잡힘");
ok(findDocs("4대보험 가입자명부 요청")[0] === "4대보험 가입자명부", "띄어쓰기가 달라도 찾고, 적힌 그대로 돌려줌");

// ── 1. AI 상담 정리
const notes = "김 대표와 원가 구조 논의. 2세 승계를 3년 안에 준비하고 싶다고 함. 다음 주 화요일까지 절세 시뮬레이션을 보내드리기로 함. 최근 3년 재무제표와 주주명부를 보내주시기로 함. 가지급금 규모는 확인 필요.";
const d = consultDigest(notes);
ok(!d.insufficient && d.summary.promises.length === 1 && d.summary.promises[0].includes("절세 시뮬레이션"), "약속: '보내드리기로' 문장 하나");
ok(d.summary.nextAction.includes("절세 시뮬레이션"), "다음 Action: 날짜가 있는 약속을 먼저");
ok(JSON.stringify(d.summary.documents) === JSON.stringify(["최근 3년 재무제표", "주주명부"]), "필요 자료 2개");
ok(d.summary.requirements.length === 1 && d.summary.requirements[0].includes("승계"), "요구사항: '하고 싶다' 문장");
ok(!d.summary.promises.some((p) => p.includes("보내주시기로")), "고객이 보낼 것(보내주시기로)은 우리 약속이 아님");
ok(d.summary.core[0] === "김 대표와 원가 구조 논의", "핵심: 약속 · 요구 · 자료만 있는 문장은 빼고 사실 문장");
ok(d.checks.some((c) => c.includes("가지급금")) && !d.summary.core.some((c) => c.includes("가지급금")), "'확인 필요' 문장은 따로 표시 · 핵심과 겹치지 않음 (자동 확정 안 함)");
ok(d.reasons[0].includes("5문장"), "근거: 읽은 문장 수");
ok(!!consultDigest("짧은 메모").insufficient && consultDigest("짧은 메모").sections.length === 0, "메모가 짧으면 지어내지 않고 '부족' 상태");
const plain = consultDigest("오늘은 회사 근황을 들었다. 공장 이전을 마쳤고 직원은 그대로다.");
ok(plain.summary.promises.length === 0 && plain.checks.some((c) => c.includes("다음 Action")), "약속 · 다음 할 일이 없으면 비워 두고 직접 적으라고 알림");
ok(JSON.stringify(consultDigest(notes)) === JSON.stringify(d), "같은 메모 → 같은 결과 (규칙 기반)");

// 요약 칸에 더하기 — 지우지 않음 · 같은 줄 두 번 안 넣음 · 다음 Action 은 비었을 때만
const m = mergeSummary({ core: ["김 대표와 원가 구조 논의"], requirements: [], promises: [], documents: ["주주 명부"], nextAction: "제안서 송부" }, d.summary);
ok(m.core.length === d.summary.core.length && m.documents.length === 2 && m.nextAction === "제안서 송부", "이미 적은 줄 · 다음 Action 은 그대로 (띄어쓰기만 다른 같은 자료도 한 번)");
ok(m.added === (d.summary.core.length - 1) + 1 + 1 + 1, `더한 줄 수 (${m.added})`);

// ── 2. AI 상담 점검
const cs: Consultation = { id: "cs_1", companyId: "co_a", date: day(-5, 10), consultantId: "u_c", type: "후속상담", channel: "방문", notes, summary: { core: ["원가 구조"], requirements: [], promises: ["절세 시뮬레이션 전달", "정관 검토 의견 전달"], documents: ["주주명부", "최근 3년 재무제표", "사업자등록증"], nextAction: "제안서 송부" } };
const tasks = [
  { ruleKey: followKey("cs_1", "next", "제안서 송부"), status: "done" as const, dueDate: day(-1) },
  { ruleKey: followKey("cs_1", "promise", "절세 시뮬레이션 전달"), status: "todo" as const, dueDate: day(-2) },
];
const docs = [
  { companyId: "co_a", name: "주주명부", status: "submitted" as const, dueDate: day(2) },
  { companyId: "co_a", name: "사업자등록증", status: "planned" as const, dueDate: day(5) },
  { companyId: "co_b", name: "최근 3년 재무제표", status: "requested" as const, dueDate: day(2) },
];
const c1 = consultCheck(cs, { tasks, docRequests: docs, now });
ok(c1.missing.map((x) => x.text).sort().join(",") === "정관 검토 의견 전달,최근 3년 재무제표", "안 만든 것: 약속 1 · 자료 1 (다른 기업의 같은 자료는 제외)");
ok(c1.headline.includes("6건 중 2건"), `결론 한 줄 (${c1.headline})`);
const lines = c1.sections.flatMap((s) => s.items);
ok(lines.some((l) => l.startsWith("제안서 송부") && l.endsWith("완료")) && lines.some((l) => l.includes("절세") && l.includes("2일 지남")), "완료 · 기한 지남 구분");
ok(lines.some((l) => l.startsWith("주주명부") && l.includes("검토 중")) && lines.some((l) => l.startsWith("사업자등록증") && l.includes("요청 예정")), "받은 자료 · 아직 안 보낸 요청 구분");
ok(c1.sections.find((s) => s.title === "우리가 약속한 것")?.tone === "warn", "놓친 것이 있는 칸은 경고");
const empty = consultCheck({ ...cs, notes: "", summary: { core: [], requirements: [], promises: [], documents: [], nextAction: "" } }, { tasks, docRequests: docs, now });
ok(!!empty.insufficient, "메모 · 요약이 다 비면 '점검할 내용 없음'");
const fromNotes = consultCheck({ ...cs, summary: { core: [], requirements: [], promises: [], documents: [], nextAction: "" } }, { tasks, docRequests: docs, now });
ok(!fromNotes.insufficient && fromNotes.missing.length === 0 && fromNotes.checks[0].includes("저장된 요약이 아닙니다"), "요약이 비면 메모에서 찾은 항목을 '저장 안 됨'으로 표시하고 만들기는 안 함");

// ── 3. AI 후속관리 추천
const base = {
  now, company: { id: "co_a", name: "가나산업", contactName: "김가나" }, consultantName: "이상담",
  projects: [{ id: "p1", name: "정책자금 준비", stage: "doc_request" as const, archived: false }],
  docRequests: [
    { id: "d1", name: "부가세 과세표준증명", status: "requested" as const, dueDate: day(-3) },
    { id: "d2", name: "주주명부", status: "submitted" as const, dueDate: day(1) },
  ],
  inquiries: [{ id: "i1", title: "신청 일정 문의", status: "open" as const, createdAt: day(-1, 9) }],
  schedules: [{ id: "s1", title: "대표 미팅", start: day(3, 14), visibleToClient: true }, { id: "s2", title: "내부 검토 회의", start: day(2, 10), visibleToClient: false }],
  tasks: [{ id: "t1", title: "가나산업 약속: 절세 시뮬레이션 전달", status: "todo" as const, dueDate: day(1), ruleKey: followKey("cs_1", "promise", "절세 시뮬레이션 전달") }],
  consultations: [{ id: "cs_1", date: day(-5, 10) }],
  contact: { days: 9, cycle: 14, due: false, lastHow: "전화" },
};
const f = clientFollowup(base);
ok(f.urgency === "today" && f.headline.startsWith("오늘 연락 권장"), "미답변 문의 · 기한 지난 자료 → 오늘 연락");
ok(f.draft.includes("부가세 과세표준증명") && f.draft.includes("기한이 지났습니다") && f.draft.includes("주주명부: 잘 받았고"), "묶음 문구: 부탁할 자료 · 받은 자료");
ok(f.draft.includes("'자료 요청' 단계") && f.draft.includes("대표 미팅") && !f.draft.includes("내부 검토 회의"), "고객 단계 이름 · 고객에게 보이는 일정만");
ok(f.draft.includes("- 절세 시뮬레이션 전달") && !f.draft.includes("약속:") && !/가나산업 약속/.test(f.draft), "약속 업무는 회사명 · 표지를 떼고");
ok(!/원|₩|계약 금액|수금/.test(f.draft.replace(/원가|요청드린|원하/g, "")), "금액 · 계약 정보는 문구에 없음");
ok(f.reasons[0].includes("9일 전") && f.reasons[0].includes("14일"), "근거: 마지막 연락 · 기준일");
const calm = clientFollowup({ ...base, docRequests: [], inquiries: [], tasks: [], schedules: [], contact: { days: 2, cycle: 14, due: false } });
ok(calm.urgency === "none" && calm.headline.includes("12일"), `급한 것 없으면 다음 정기 연락까지 남은 날 (${calm.headline})`);
const gap = clientFollowup({ ...base, docRequests: [], inquiries: [], tasks: [], schedules: [], contact: { days: 20, cycle: 14, due: true } });
ok(gap.urgency === "today" && gap.draft.includes("별고 없으셨는지요"), "연락 공백만으로도 오늘 연락 · 안부 인사");
const none = clientFollowup({ ...base, projects: [], docRequests: [], inquiries: [], schedules: [], tasks: [], consultations: [], contact: { cycle: 14, due: false } });
ok(!!none.insufficient && none.draft === "", "기록이 없으면 추천을 지어내지 않음");

// ── 4. AI 회신 초안
const msg = (body: string, role: Message["authorRole"], at: string): Message => ({ id: body, authorId: "x", authorRole: role, body, createdAt: at });
const rbase = {
  now, company: { name: "가나산업", contactName: "김가나" }, consultantName: "이상담",
  project: { name: "정책자금 준비", stage: "review" as const },
  docRequests: [{ name: "부가세 과세표준증명", status: "revision" as const, dueDate: day(2), reviewNote: "최근 1년분" }, { name: "주주명부", status: "reviewing" as const, dueDate: day(1) }],
  schedules: [{ title: "대표 미팅", start: day(3, 14), location: "본사", visibleToClient: true }, { title: "내부 회의", start: day(1, 10), visibleToClient: false }],
  results: [],
};
const r1 = inquiryReply({ ...rbase, inquiry: { title: "자료 다 낸 건가요?", category: "자료", projectId: "p1", messages: [msg("자료 다 낸 건가요?", "client", day(-1, 9))] } });
ok(r1.draft.includes("보완이 필요합니다 (최근 1년분)") && r1.draft.includes("주주명부: 잘 받았고") && r1.checks.length === 0, "자료 문의: 보완 사유 · 받은 자료를 실제 상태로");
const r2 = inquiryReply({ ...rbase, schedules: [rbase.schedules[1]], inquiry: { title: "미팅 언제죠", category: "일정", messages: [] } });
ok(!r2.draft.includes("내부 회의") && r2.checks.some((c) => c.includes("일정")), "일정 문의: 고객에게 안 보이는 일정은 안 넣고, 없으면 확인 필요");
const r3 = inquiryReply({ ...rbase, inquiry: { title: "어디까지 됐나요", category: "진행상황", messages: [] } });
ok(r3.draft.includes("'자료 검토 중' 단계") && r3.draft.includes("「부가세 과세표준증명」"), "진행 문의: 고객 단계 · 남은 자료");
const r4 = inquiryReply({ ...rbase, inquiry: { title: "보고서 언제", category: "결과물", messages: [] } });
ok(r4.checks.some((c) => c.includes("결과물")) && !/보장|반드시 승인|확정/.test(r4.draft), "결과물 없음 → 확인 필요 · 결과를 장담하는 말 없음");
const r5 = inquiryReply({ ...rbase, inquiry: { title: "기타", category: "기타", messages: [] } });
ok(r5.checks.length === 1 && r5.headline.includes("확인할 점"), "기타 문의: 근거를 붙이지 않았다고 알림");

// ── AI 목록 · 외부 전송 없음
ok(AI_ACTIONS.length === 5 && AI_ACTIONS.every((a) => a.mode === "rule" && a.reads.length && a.human), "AI 목록 5개 · 전부 규칙 기반 · 읽는 것과 사람이 할 일이 적혀 있음");
ok(AI_MODE_LABEL.rule === "규칙 기반 · 외부 AI 미연결", "방식 표시 문구");
const src = readFileSync(new URL("../../src/lib/ai-engines.ts", import.meta.url), "utf8");
ok(!/fetch\(|https?:\/\/|XMLHttpRequest|WebSocket/.test(src), "엔진은 외부로 아무것도 보내지 않음 (네트워크 호출 없음)");
ok(!/\(\?<[=!]/.test(src), "뒤를 보는 정규식 없음 (구형 iOS 사파리 보호)");

if (fail) { console.log(`\n실패 ${fail}`); process.exit(1); } else console.log("\n전부 통과");
