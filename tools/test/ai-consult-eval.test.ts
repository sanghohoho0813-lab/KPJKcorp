// AI 상담 정리 — 가상 메모 평가 세트(tools/ai-eval)의 점수가 떨어지지 않는지 + 날짜 · 약속 판정 규칙. 시험용 값은 지어낸 것.
// 기준선(2026-12-08): 개선 전 holdout 약속 재현율 60% · 필요 자료 52% · 기한 6/20 → 개선 후 100% · 88% · 20/20.
// 가상 메모 점수이며 실제 상담 메모 성능이 아니다 — 규칙을 바꿀 때 점수가 내려가면 이 시험이 막는다.
import { evaluate } from "../ai-eval/run";
import { findDocs, isPromise, parseDue, splitSentences } from "../../src/lib/ai-engines";
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? "OK  " : "FAIL") + " " + m); if (!c) fail++; };

// ── 날짜 (상담일 2026-12-01 화요일 10시 · 한국 시간)
const base = new Date("2026-12-01T10:00:00+09:00");
const cases: [string, string | undefined][] = [
  ["다음 주 월요일까지 보내드리기로", "2026-12-07"], ["금요일까지 전달 예정", "2026-12-04"], ["이번 주 금요일 오후 3시 통화", "2026-12-04"],
  ["이번 주 안에 메일로 드리겠다", "2026-12-04"], ["다음 주 중 답변드리기로", "2026-12-11"], ["12월 12일까지 회신", "2026-12-12"],
  ["12/9(화) 오전 방문", "2026-12-09"], ["오늘 중으로 카톡", "2026-12-01"], ["내일 문자로 안내", "2026-12-02"], ["모레 미팅", "2026-12-03"],
  ["1/10 재방문", "2027-01-10"], ["지난 11월 3일에 받은 자료", undefined], ["2024~2025 원천징수", undefined], ["퇴사 후 30일 이내 신고", undefined],
  ["화요일까지", "2026-12-08"],
];
for (const [s, want] of cases) ok(parseDue(s, base) === want, `날짜 "${s}" → ${want ?? "없음"} (${parseDue(s, base) ?? "없음"})`);
ok(parseDue("다음 주 목요일까지 보고서 드리고 12월 20일 최종 보고", base) === "2026-12-10", "한 문장에 날짜 둘 → 이른 날");

// ── 약속인가 (우리가 하기로 한 일)
const yes = ["연락드림", "바로 문자로 안내드림", "다음 주 화요일까지 목차 초안 전달", "금요일까지 송부", "작성해서 공유 예정", "이번 주 금요일 통화하기로", "3자 미팅 잡기로 함", "보내주시면 시뮬레이션 해서 드리기로"];
const no = ["재무제표 보내주시기로 함", "메일로 받기로 함", "준비해 두시라고 말씀드림", "30쪽 내외로 안내", "직원 교육은 나중에 다시 얘기하기로", "필요하다고 말씀드렸고요", "12월 10일 지급 예정", "공정 흐름도는 회사에서 그려 주시기로 함"];
for (const s of yes) ok(isPromise(s), `약속: "${s}"`);
for (const s of no) ok(!isPromise(s), `약속 아님: "${s}"`);

// ── 문장 나누기 · 자료 이름
ok(splitSentences("상담했고, 견적을 보내드리기로 했고, 교육 이력은 없다고 하심").length === 3, "쉼표로 이어진 긴 문장은 이음말 뒤에서 나눔");
ok(splitSentences("필요 서류: 부가세 신고서, 법인세 신고서, 금융거래확인서").length === 1, "자료 나열의 쉼표는 안 나눔");
ok(splitSentences("특허 2건 / 12/10 재방문").length === 2 && splitSentences("특허 2건 / 12/10 재방문")[1] === "12/10 재방문", "' / ' 구분은 나누고 12/10 날짜는 그대로");
ok(JSON.stringify(findDocs("재무제표 2개년, 특허 목록 받기로")) === JSON.stringify(["재무제표 2개년", "특허 목록"]), "사전 이름 + 뒷말(2개년) · 사전에 없는 이름(…목록)");
ok(JSON.stringify(findDocs("연구 공간은 따로 칸막이가 있는지 사진을 보내주시기로")) === JSON.stringify(["사진"]), "끝말로 찾은 이름에서 조사 · 어미로 끝나는 앞말은 뗌");
ok(findDocs("1차 지급 내역서 보내주시기로")[0] === "1차 지급 내역서", "사전에 없는 자료(…내역서)");

// ── 평가 세트 점수 하한 (내려가면 실패)
const dev = evaluate("dev"), hold = evaluate("holdout");
const floor = (s: typeof dev, c: keyof typeof dev.cats, p: number, r: number) => ok(s.cats[c].precision >= p && s.cats[c].recall >= r, `${s.set} ${c} 정밀도 ≥ ${p * 100}% · 재현율 ≥ ${r * 100}% (${Math.round(s.cats[c].precision * 100)}% · ${Math.round(s.cats[c].recall * 100)}%)`);
floor(dev, "promises", 0.95, 0.95); floor(dev, "documents", 0.95, 0.95); floor(dev, "requirements", 0.9, 0.9); floor(dev, "checks", 0.95, 0.95);
floor(hold, "promises", 0.95, 0.95); floor(hold, "documents", 0.95, 0.85); floor(hold, "requirements", 0.85, 0.85); floor(hold, "checks", 0.95, 0.9);
ok(dev.due.ok === dev.due.total && hold.due.ok === hold.due.total, `기한 날짜 전부 맞음 (dev ${dev.due.ok}/${dev.due.total} · holdout ${hold.due.ok}/${hold.due.total})`);
ok(dev.next.ok === dev.next.total && hold.next.ok === hold.next.total, `다음 할 일 전부 맞음 (dev ${dev.next.ok}/${dev.next.total} · holdout ${hold.next.ok}/${hold.next.total})`);

if (fail) { console.log(`\n실패 ${fail}`); process.exit(1); } else console.log("\n전부 통과");
