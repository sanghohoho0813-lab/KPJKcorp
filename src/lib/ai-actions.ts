/**
 * AI 버튼 목록 — 화면의 보라색 AI 버튼은 전부 여기에 있어야 한다.
 * 설정 화면의 AI 상태, 버튼의 방식 표시, 결과 창의 설명이 모두 이 목록 하나에서 나온다.
 * mode 가 "rule" 인 동안은 외부 AI 로 아무것도 보내지 않는다 (규칙 기반 · 이 기기 안에서 계산).
 */
export type AiMode = "rule";
export const AI_MODE_LABEL: Record<AiMode, string> = { rule: "규칙 기반 · 외부 AI 미연결" };

export interface AiActionDef {
  id: "brief" | "consult-digest" | "consult-check" | "client-followup" | "inquiry-reply";
  name: string;
  /** 버튼이 있는 곳 */
  where: string;
  /** 무엇을 읽나 */
  reads: string[];
  /** 무엇을 돌려주나 */
  output: string;
  /** 사람이 하는 일 — 자동으로 저장 · 발송하지 않는다 */
  human: string;
  mode: AiMode;
}

export const AI_ACTIONS: AiActionDef[] = [
  {
    id: "brief",
    name: "AI 업무 브리핑",
    where: "대시보드 · AI 업무 브리핑",
    reads: ["자료 기한", "업무 기한", "미답변 문의", "프로젝트 마지막 활동", "견적 · 계약 대기", "고객 접촉 기록"],
    output: "오늘 먼저 처리할 일 목록 + 왜(근거) + 바로 실행 버튼",
    human: "실행 버튼을 누를 때만 업무 · 초안 · 단계가 바뀝니다",
    mode: "rule",
  },
  {
    id: "consult-digest",
    name: "AI 상담 정리",
    where: "상담 기록 작성 · 수정",
    reads: ["담당자가 적은 상담 메모"],
    output: "핵심 · 요구사항 · 약속 · 필요 자료 · 다음 Action 으로 나눈 요약 + 약속한 날짜(후속 업무 기한)",
    human: "결과를 보고 '요약 칸에 넣기'를 눌러야 들어가며, 저장 전까지 고칠 수 있습니다",
    mode: "rule",
  },
  {
    id: "consult-check",
    name: "AI 상담 점검",
    where: "상담 기록 목록 · 기업 상세 상담 탭",
    reads: ["상담 요약(다음 Action · 약속 · 필요 자료)", "업무함", "요청자료"],
    output: "상담에서 정한 것이 업무 · 자료 요청으로 이어졌는지, 기한을 넘긴 것은 없는지",
    human: "빠진 항목은 '업무 · 요청 만들기'를 눌러야 만들어집니다",
    mode: "rule",
  },
  {
    id: "client-followup",
    name: "AI 후속관리 추천",
    where: "기업 상세 · 지금 할 일",
    reads: ["연락 기록 · 연락 기준일", "요청 중인 자료", "미답변 문의", "상담에서 약속한 업무", "고객에게 보이는 일정", "진행 단계"],
    output: "언제 연락할지 + 그 연락에서 한 번에 챙길 것 + 묶음 안내 문구",
    human: "문구는 복사만 합니다. 연락 후 '연락 기록'을 직접 남깁니다",
    mode: "rule",
  },
  {
    id: "inquiry-reply",
    name: "AI 회신 초안",
    where: "문의 · 커뮤니케이션",
    reads: ["문의 유형 · 고객 메시지", "요청자료 상태", "예정 일정", "진행 단계", "공유한 결과물"],
    output: "문의 유형에 맞춰 실제 기록을 붙인 답변 초안",
    human: "답변 칸에 넣은 뒤 고쳐서 '답변 등록'을 눌러야 고객에게 갑니다",
    mode: "rule",
  },
];

export const aiAction = (id: AiActionDef["id"]) => AI_ACTIONS.find((a) => a.id === id)!;
