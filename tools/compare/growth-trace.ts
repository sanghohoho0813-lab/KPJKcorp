// 문제 2(자기주도 성장과제) 작동 기록 — 실제 판단 함수(src/lib/growth.ts)와 실제 업무 엔진(src/lib/store.ts)을 실행해
// "기업 정보 → 과제와 근거 → 대표 직접 실행 → 완료 → 재판단 · 담당자 확인 업무"를 그대로 남긴다.
// 실행: npx tsx tools/compare/growth-trace.ts [--save]
// 가상 기업(에이정밀 · 데모 자료)으로 한 개발환경 시험이다. 실제 고객 실적이 아니다.
import { mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { useStore } from "../../src/lib/store";
import { growthBoard } from "../../src/lib/growth";
import { checkProgress, checksOf, nextStep } from "../../src/lib/self-run";

const S = useStore;
const CO = "co_a", CLIENT = "c_a";
const now = new Date();
const board = () => { const st = S.getState(); const company = st.companies.find((c) => c.id === CO)!; return growthBoard({ company, projects: st.projects, opportunities: st.opportunities, docRequests: st.docRequests, quotes: st.quotes, results: st.results, schedules: st.schedules, now, selfRuns: st.selfRuns }); };
const brief = (b: ReturnType<typeof board>) => ({
  suggested: b.suggested.map((x) => ({ area: x.area, basis: x.basis, reason: x.reason })),
  review: b.review.map((x) => x.area), proposed: b.proposed.map((x) => x.area),
  completed: b.completed.map((x) => x.area), active: b.active.map((x) => x.area), self: b.self.map((x) => ({ area: x.area, progress: x.progress, step: x.stepLabel })),
});
const c = S.getState().companies.find((x) => x.id === CO)!;
const input = { 기업: c.name, 법인형태: c.entityType, 설립: c.establishedAt, 인원: c.employees ?? c.employeeBand, 업종: c.industry, 관심: c.interests ?? [] };
const steps: { step: string; result: unknown }[] = [];
// 0. 같은 판단 함수로 데모 기업 6곳 — 기업 정보가 다르면 과제와 근거가 달라진다(모든 기업에 같은 목록을 주는 게시판 방식과 대비)
const perCompany = S.getState().companies.filter((x) => !x.archived).map((co) => {
  const st = S.getState();
  const g = growthBoard({ company: co, projects: st.projects, opportunities: st.opportunities, docRequests: st.docRequests, quotes: st.quotes, results: st.results, schedules: st.schedules, now, selfRuns: st.selfRuns });
  return { 기업: co.name, 법인형태: co.entityType, 설립: co.establishedAt, 인원: co.employees ?? co.employeeBand, 업종: co.industry, 과제: g.suggested.map((x) => `${x.area}(${x.basis})`) };
});
const b0 = board();
steps.push({ step: "1. 기업 정보로 판단한 과제", result: brief(b0) });

S.setState({ session: { userId: CLIENT, role: "client", companyId: CO, signedInAt: now.toISOString() } });
const area = b0.suggested.find((x) => x.area === "기업부설연구소")?.area ?? b0.suggested[0].area;
const runId = S.getState().startSelfRun({ companyId: CO, kind: "growth", targetKey: area, targetTitle: area })!;
const runOf = () => S.getState().selfRuns.find((r) => r.id === runId)!;
steps.push({ step: `2. 대표가 '${area}' 직접 알아보기 시작`, result: { status: runOf().status, checks: checkProgress(runOf()), next: nextStep(runOf()) } });
const keys = checksOf(runOf()).map((x) => x.key);
S.getState().toggleSelfCheck(runId, keys[0], true);
steps.push({ step: "3. 확인 항목 1개 체크", result: { checked: checksOf(runOf())[0].label, checks: checkProgress(runOf()), next: nextStep(runOf()) } });
const before = S.getState().tasks.length;
S.getState().setSelfStatus(runId, "done", "시험: 연구소 인정서 받음");
const st = S.getState();
const newTasks = st.tasks.slice(0, st.tasks.length - before).map((t) => ({ title: t.title, assignee: t.assigneeId, due: t.dueDate.slice(0, 10) }));
const notices = st.notifications.filter((n) => n.audience === "internal" && n.companyId === CO).slice(0, 1).map((n) => n.title);
const b1 = board();
steps.push({ step: "4. 대표가 '완료'로 바꿈 → 재판단", result: { status: runOf().status, newTasksForConsultant: newTasks, notification: notices, ...brief(b1) } });

const out = { runAt: now.toISOString(), perCompany, input, steps };
console.log(JSON.stringify(out, null, 2));
if (process.argv.includes("--save")) {
  let commit = "unknown"; try { commit = execSync("git rev-parse --short HEAD").toString().trim(); } catch { /* */ }
  mkdirSync("tools/compare/results", { recursive: true });
  const file = `tools/compare/results/${now.toISOString().slice(0, 10)}-growth-trace.json`;
  writeFileSync(file, JSON.stringify({ ...out, commit, note: "가상 기업 · 개발환경 시험. 규칙 기반 판단(학습형 AI 아님)." }, null, 2) + "\n");
  console.error(`저장: ${file}`);
}
