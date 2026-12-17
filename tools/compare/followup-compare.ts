// 동일 조건 비교시험 — 문제 1(기업정보 분산과 관리 누락)
// 같은 사건 기록을 두 방식에 넣고, 사람이 정한 "필요한 후속 조치" 정답과 비교한다.
//   기준선: 기한만 적어 두고 같은 기준일에 알림을 받는 방식(엑셀 · 달력 기한 알림의 재현 — 특정 제품이 아님).
//          자료 · 계약 · 견적의 날짜는 알지만 상태(제출 여부 · 서명 여부 · 회신 여부)와 사건(제출 · 문의)은 모른다.
//   KPJK  : 실제 업무 엔진(src/lib/store.ts)을 그대로 실행한다 — 자료 제출 · 검토 · 문의 · 답변 동작과 시간 규칙 동기화.
// 실행: npx tsx tools/compare/followup-compare.ts [--save]
// 가상 기업 · 가상 자료로 한 개발환경 시험이다. 실제 운영 실적이 아니다.
import { mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { useStore } from "../../src/lib/store";
import type { Contract, DocumentRequest, Project, Quote, ResultFile, Task } from "../../src/lib/types";

const DAY = 864e5;
const now = new Date();
const at = (days: number, hour = 18) => { const d = new Date(now.getTime() + days * DAY); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
const CO = "co_a", CONSULTANT = "u_park", CLIENT = "c_a";
const S = useStore;
const as = (userId: string, role: "admin" | "consultant" | "client", companyId?: string) => S.setState({ session: { userId, role, companyId, signedInAt: now.toISOString() } });

// ── 사건 기록(가상 기업 A — 시험용 항목만 T_ 로 시작)
const project: Project = { id: "T_P1", companyId: CO, name: "시험 프로젝트(정책자금 준비)", type: "정책자금", consultantId: CONSULTANT, startDate: at(-10), dueDate: at(30), stage: "doc_request", description: "비교시험용", stageChangedAt: at(-10), clientVisible: true };
const req = (id: string, name: string, status: DocumentRequest["status"], due: number, files = 0): DocumentRequest => ({ id, projectId: "T_P1", companyId: CO, name, description: "", requestedAt: at(-10), dueDate: at(due), status, assigneeId: CONSULTANT, files: Array.from({ length: files }, (_, i) => ({ id: `${id}_f${i}`, fileName: `${name}.pdf`, size: 1000, uploadedAt: at(-6), uploadedBy: CLIENT, version: i + 1 })) });
const docs = [
  req("T_R1", "법인세 신고서", "requested", 3),            // 기한 전 — 고객이 제출 → 보완 요청 → 다시 제출
  req("T_R2", "4대보험 가입자 명부", "requested", -5),     // 기한 5일 지남 · 미제출
  req("T_R3", "주주명부", "submitted", -5, 1),             // 기한 지났지만 이미 제출됨
];
const contract = (id: string, status: Contract["status"]): Contract => ({ id, companyId: CO, projectId: "T_P1", title: `시험 계약 ${id}`, status, period: "1년", scope: "시험", endDate: at(20), ...(status === "signed" ? { signedAt: at(-300) } : { sentAt: at(-3) }) });
const contracts = [contract("T_C1", "signed"), contract("T_C2", "sent")]; // 둘 다 종료일 20일 뒤 — 하나는 서명, 하나는 아직 미서명
const quote = (id: string, status: Quote["status"]): Quote => ({ id, companyId: CO, title: `시험 견적 ${id}`, scope: "시험", period: "3개월", items: [], discountPct: 0, validUntil: at(2), status, createdBy: CONSULTANT, createdAt: at(-12), sentAt: at(-10), ...(status === "accepted" ? { respondedAt: at(-1) } : {}) });
const quotes = [quote("T_Q1", "sent"), quote("T_Q2", "accepted")];       // 유효기간 2일 남음 — 하나는 무회신, 하나는 이미 수락
const result = (id: string, name: string): ResultFile => ({ id, projectId: "T_P1", companyId: CO, name, kind: "보고서", sharedAt: at(-8, 10), sharedBy: CONSULTANT, size: 1000, description: "" });
const results = [result("T_F1", "시험 진단 보고서 A"), result("T_F2", "시험 진단 보고서 B")]; // 8일 전 공유 — A 는 안 열어 봄, B 는 열어 봄

// ── 정답: 사람이 판단한 "필요한 후속 조치"와 "만들면 안 되는 것"
type Need = { id: string; what: string; need: boolean; event: boolean };
const NEEDS: Need[] = [
  { id: "N1", what: "법인세 신고서 제출 → 담당자 검토", need: true, event: true },
  { id: "N2", what: "법인세 신고서 보완 후 다시 제출 → 다시 검토", need: true, event: true },
  { id: "N3", what: "4대보험 가입자 명부 기한 5일 초과 · 미제출 → 독촉", need: true, event: false },
  { id: "N4", what: "4대보험 가입자 명부 늦게 제출 → 담당자 검토", need: true, event: true },
  { id: "N5", what: "고객 문의 접수 → 답변", need: true, event: true },
  { id: "N6", what: "서명된 계약 종료 20일 전 → 갱신 협의", need: true, event: false },
  { id: "N7", what: "발송 견적 유효기간 2일 · 무회신 → 회신 확인", need: true, event: false },
  { id: "N8", what: "결과 보고서 8일 미열람 → 확인 안내", need: true, event: false },
  { id: "X1", what: "주주명부: 기한 지났지만 이미 제출됨 → 독촉하면 안 됨", need: false, event: false },
  { id: "X2", what: "미서명 계약(종료일만 있음) → 갱신 협의 아님", need: false, event: false },
  { id: "X3", what: "이미 수락된 견적 → 회신 확인 아님", need: false, event: false },
  { id: "X4", what: "이미 열어 본 결과 보고서 → 확인 안내 아님", need: false, event: false },
];

// ── 기준선: 날짜만 안다(같은 기준일: 자료 기한 3일 초과 · 계약 30일 전 · 견적 3일 전). 상태 · 사건은 모른다
function baseline() {
  const fired = new Set<string>();
  for (const d of docs) if ((now.getTime() - new Date(d.dueDate).getTime()) / DAY >= 3) fired.add(d.id === "T_R2" ? "N3" : d.id === "T_R3" ? "X1" : d.id);
  for (const c of contracts) if ((new Date(c.endDate!).getTime() - now.getTime()) / DAY <= 30) fired.add(c.id === "T_C1" ? "N6" : "X2");
  for (const q of quotes) if ((new Date(q.validUntil).getTime() - now.getTime()) / DAY <= 3) fired.add(q.id === "T_Q1" ? "N7" : "X3");
  // 자료 제출 · 다시 제출 · 문의 같은 사건과 결과자료 열람 여부는 날짜가 아니므로 알림이 생기지 않는다.
  // 알림은 해결돼도 스스로 꺼지지 않는다(사람이 지워야 한다).
  return { fired, closedAfterResolve: 0, closable: [...fired].filter((x) => x === "N3").length, stageAuto: false, duplicatesAfterRepeat: 0 };
}

// ── KPJK: 실제 엔진 실행
function kpjk() {
  const st0 = S.getState();
  S.setState({
    projects: [project, ...st0.projects], docRequests: [...docs, ...st0.docRequests], contracts: [...contracts, ...st0.contracts],
    quotes: [...quotes, ...st0.quotes], results: [...results, ...st0.results],
    activities: [{ id: "T_A1", type: "result_downloaded", companyId: CO, projectId: "T_P1", actorId: CLIENT, actorRole: "client", at: at(-5, 11), text: "결과자료 열람: 시험 진단 보고서 B" }, ...st0.activities],
  });
  const mine = (pred: (t: Task) => boolean) => S.getState().tasks.filter((t) => t.companyId === CO && pred(t));
  const hit = new Map<string, Task | undefined>();
  // 1) 시간 규칙 — 같은 날 3번 돌려도 같은 대상에는 한 번만
  as("u_admin", "admin");
  S.getState().syncRuleTasks(); S.getState().syncRuleTasks(); S.getState().syncRuleTasks();
  const rule = (k: string) => mine((t) => t.ruleKey === k);
  const dup = ["doc_overdue_followup:T_R2", "contract_renewal:T_C1", "quote_expiring:T_Q1", "result_unread:T_F1"].reduce((n, k) => n + Math.max(0, rule(k).length - 1), 0);
  hit.set("N3", rule("doc_overdue_followup:T_R2")[0]);
  hit.set("X1", rule("doc_overdue_followup:T_R3")[0]);
  hit.set("N6", mine((t) => t.ruleKey?.startsWith("contract_renewal:T_C1") ?? false)[0]);
  hit.set("X2", mine((t) => t.ruleKey?.startsWith("contract_renewal:T_C2") ?? false)[0]);
  hit.set("N7", rule("quote_expiring:T_Q1")[0]);
  hit.set("X3", rule("quote_expiring:T_Q2")[0]);
  hit.set("N8", rule("result_unread:T_F1")[0]);
  hit.set("X4", rule("result_unread:T_F2")[0]);
  // 2) 고객이 법인세 신고서 제출 → 검토 업무
  const review = (name: string) => mine((t) => t.type === "자료검토" && t.title.includes(name) && t.status !== "done");
  as(CLIENT, "client", CO); S.getState().uploadDocument("T_R1", { fileName: "법인세신고서_v1.pdf", size: 1000 }, CLIENT);
  hit.set("N1", review("법인세 신고서")[0]);
  // 3) 담당자 보완 요청 → 첫 검토 업무는 끝나고 고객에게 사유가 간다 → 고객 다시 제출 → 새 검토 업무
  as(CONSULTANT, "consultant"); S.getState().reviewDocument("T_R1", "revision", "최근 연도분으로 다시 부탁드립니다", CONSULTANT);
  const firstClosed = review("법인세 신고서").length === 0;
  const revisionNotice = S.getState().notifications.some((n) => n.audience === "client" && n.companyId === CO && n.title.includes("보완 요청") && n.title.includes("법인세 신고서"));
  as(CLIENT, "client", CO); S.getState().uploadDocument("T_R1", { fileName: "법인세신고서_v2.pdf", size: 1000 }, CLIENT);
  hit.set("N2", review("법인세 신고서")[0]);
  const v2 = S.getState().docRequests.find((d) => d.id === "T_R1")?.files.length === 2;
  // 4) 늦은 자료 제출 → 검토 업무 + 요청자료가 모두 들어오면 프로젝트 단계가 스스로 바뀜
  S.getState().uploadDocument("T_R2", { fileName: "가입자명부.xlsx", size: 1000 }, CLIENT);
  hit.set("N4", review("4대보험 가입자 명부")[0]);
  const stageAuto = S.getState().projects.find((p) => p.id === "T_P1")?.stage === "doc_received";
  // 5) 검토 완료 → 그 자료의 검토 · 독촉 업무가 함께 끝남
  as(CONSULTANT, "consultant"); S.getState().reviewDocument("T_R2", "done", undefined, CONSULTANT);
  const overdueClosed = rule("doc_overdue_followup:T_R2").every((t) => t.status === "done") && review("4대보험 가입자 명부").length === 0;
  // 6) 고객 문의 → 답변 업무 → 답변하면 끝남
  as(CLIENT, "client", CO); S.getState().createInquiry({ companyId: CO, projectId: "T_P1", title: "시험 문의: 자료 제출 기한 연장 가능한가요", category: "일정", body: "시험" }, CLIENT);
  hit.set("N5", mine((t) => t.type === "문의응대" && t.title.includes("시험 문의") && t.status !== "done")[0]);
  const iq = S.getState().inquiries.find((i) => i.title.startsWith("시험 문의"))!;
  as(CONSULTANT, "consultant"); S.getState().replyInquiry(iq.id, "가능합니다.", CONSULTANT, "consultant");
  const inquiryClosed = mine((t) => t.type === "문의응대" && t.title.includes("시험 문의")).every((t) => t.status === "done");
  // 끝난 것: 보완 요청 뒤 첫 검토 · 늦은 자료의 검토 + 독촉 · 문의 답변 (해결된 일이 업무함에 남지 않아야 한다)
  const closures = [firstClosed, overdueClosed, inquiryClosed];
  return { hit, dup, closures, stageAuto, revisionNotice, v2 };
}

const b = baseline();
const k = kpjk();
const rows = NEEDS.map((n) => {
  const base = b.fired.has(n.id);
  const sys = !!k.hit.get(n.id);
  const t = k.hit.get(n.id);
  return { ...n, baseline: base, kpjk: sys, detail: t ? `${t.title} · 담당 ${t.assigneeId} · 기한 ${t.dueDate.slice(0, 10)}${t.priority === "urgent" ? " · 긴급" : ""}` : "" };
});
const needed = rows.filter((r) => r.need), notNeeded = rows.filter((r) => !r.need);
const summary = {
  kpjk: { caught: needed.filter((r) => r.kpjk).length, needed: needed.length, falseAlarms: notNeeded.filter((r) => r.kpjk).length, duplicates: k.dup, closed: k.closures.filter(Boolean).length, closable: k.closures.length, stageAuto: k.stageAuto },
  baseline: { caught: needed.filter((r) => r.baseline).length, needed: needed.length, falseAlarms: notNeeded.filter((r) => r.baseline).length, duplicates: b.duplicatesAfterRepeat, closed: b.closedAfterResolve, closable: b.closable, stageAuto: b.stageAuto },
  extra: { revisionNoticeToClient: k.revisionNotice, resubmittedVersion2: k.v2 },
};

console.log("동일 조건 비교시험 — 문제 1 (가상 기업 · 개발환경)\n");
for (const r of rows) console.log(`${r.id.padEnd(3)} ${r.need ? "필요" : "불필요"}  기준선 ${r.baseline ? "알림" : "  -  "}  KPJK ${r.kpjk ? "업무" : "  -  "}  ${r.what}${r.detail ? `\n        → ${r.detail}` : ""}`);
const s = summary;
console.log(`\n필요한 후속 조치 포착  KPJK ${s.kpjk.caught}/${s.kpjk.needed} · 기준선 ${s.baseline.caught}/${s.baseline.needed}`);
console.log(`불필요한 알림 · 업무    KPJK ${s.kpjk.falseAlarms}/4 · 기준선 ${s.baseline.falseAlarms}/4`);
console.log(`같은 규칙 3회 실행 중복  KPJK ${s.kpjk.duplicates}`);
console.log(`해결 뒤 스스로 끝남      KPJK ${s.kpjk.closed}/${s.kpjk.closable} · 기준선 ${s.baseline.closed}/${s.baseline.closable}(만든 알림 중 해결된 것)`);
console.log(`요청자료 전부 제출 → 단계 자동 변경  KPJK ${s.kpjk.stageAuto ? "예" : "아니오"} · 기준선 아니오`);
console.log(`보완 사유 고객 알림 ${s.extra.revisionNoticeToClient ? "예" : "아니오"} · 다시 낸 파일 2판 보관 ${s.extra.resubmittedVersion2 ? "예" : "아니오"}`);

if (process.argv.includes("--save")) {
  let commit = "unknown"; try { commit = execSync("git rev-parse --short HEAD").toString().trim(); } catch { /* 저장소 밖 */ }
  mkdirSync("tools/compare/results", { recursive: true });
  const file = `tools/compare/results/${now.toISOString().slice(0, 10)}-followup.json`;
  writeFileSync(file, JSON.stringify({ runAt: now.toISOString(), commit, node: process.version, note: "가상 기업 · 개발환경 시험. 기준선은 기한 알림 방식의 재현이며 특정 제품이 아님.", rows, summary }, null, 2) + "\n");
  console.log(`\n저장: ${file}`);
}
const ok = s.kpjk.caught === s.kpjk.needed && s.kpjk.falseAlarms === 0 && s.kpjk.duplicates === 0 && s.kpjk.closed === s.kpjk.closable && s.kpjk.stageAuto;
process.exit(ok ? 0 : 1);
