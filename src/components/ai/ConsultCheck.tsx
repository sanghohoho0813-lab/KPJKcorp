"use client";

import { useState, type ReactNode } from "react";
import { useStore } from "@/lib/store";
import { can } from "@/lib/permissions";
import { addDays, iso } from "@/lib/format";
import { consultCheck, type ConsultCheck as Result } from "@/lib/ai-engines";
import type { Consultation } from "@/lib/types";
import { Button } from "@/components/ui/ui";
import { AiActionButton, AiResultPanel } from "./AiAction";

/**
 * AI 상담 점검 — 상담에서 정한 것(다음 Action · 약속 · 필요 자료)이 실제 업무 · 자료 요청으로 이어졌는지.
 * 빠진 것은 여기서 바로 만들 수 있다. 업무와 자료 요청(고객에게 알림이 가는 일)은 버튼을 나눠 따로 누르게 한다.
 */
export function ConsultCheckRow({ cs, leading }: { cs: Consultation; leading?: ReactNode }) {
  const tasks = useStore((s) => s.tasks);
  const docRequests = useStore((s) => s.docRequests);
  const role = useStore((s) => s.session?.role);
  const me = useStore((s) => s.session?.userId) ?? "u_admin";
  const make = useStore((s) => s.createConsultFollowUps);
  const logAi = useStore((s) => s.logAiAction);
  const toast = useStore((s) => s.toast);
  const [open, setOpen] = useState(false);
  // 결과는 열려 있는 동안 기록이 바뀌면 같이 바뀐다 (만들기를 누르면 바로 '진행 중'으로)
  const result: Result | null = open ? consultCheck(cs, { tasks, docRequests, now: new Date() }) : null;
  const missTasks = result?.missing.filter((m) => m.kind !== "doc") ?? [];
  const missDocs = result?.missing.filter((m) => m.kind === "doc") ?? [];
  const mayTask = can(role, "task.create");
  const mayDoc = can(role, "doc.request");

  const create = (picks: typeof missTasks, what: string) => {
    const due = { task: iso(addDays(new Date(), 3, 18)), doc: iso(addDays(new Date(), 7, 18)) };
    const r = make(cs.id, picks.map((m) => ({ kind: m.kind, text: m.text })), due, me);
    logAi(`AI 상담 점검 — ${what}`, { companyId: cs.companyId, kind: "ai_consult_check" }, me);
    toast(r.tasks || r.docs ? [r.tasks ? `업무 ${r.tasks}건` : "", r.docs ? `자료 요청 ${r.docs}건` : ""].filter(Boolean).join(" · ") + "을 만들었습니다." : "이미 만들어져 있어 새로 만든 것이 없습니다.");
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {leading}
        <AiActionButton action="consult-check" pressed={open} onClick={() => setOpen((v) => !v)} />
      </div>
      {result && (
        <AiResultPanel
          action="consult-check"
          result={result}
          onClose={() => setOpen(false)}
          className="mt-2"
          footnote={(mayTask && missTasks.length > 0) || (mayDoc && missDocs.length > 0) ? "업무 기한은 3일 뒤, 자료 제출 기한은 7일 뒤로 만들어집니다 (만든 뒤 업무함 · 요청자료에서 바꿀 수 있음). 자료 요청은 고객에게 알림이 갑니다." : undefined}
          actions={
            <>
              {mayTask && missTasks.length > 0 && <Button size="sm" variant="accent" data-testid="ai-make-tasks" onClick={() => create(missTasks, `업무 ${missTasks.length}건 만들기`)}>업무 {missTasks.length}건 만들기</Button>}
              {mayDoc && missDocs.length > 0 && <Button size="sm" variant="outline" data-testid="ai-make-docs" onClick={() => create(missDocs, `자료 요청 ${missDocs.length}건 보내기`)}>자료 요청 {missDocs.length}건 보내기</Button>}
            </>
          }
        />
      )}
    </>
  );
}
