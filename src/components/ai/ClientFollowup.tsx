"use client";

import { useMemo, useState } from "react";
import { Copy, PhoneCall } from "lucide-react";
import { useStore } from "@/lib/store";
import { clientFollowup } from "@/lib/ai-engines";
import type { Company } from "@/lib/types";
import { Button, Textarea } from "@/components/ui/ui";
import { useContactStatus } from "@/components/domain/ContactLog";
import { AiResultPanel } from "./AiAction";

/**
 * AI 후속관리 추천 — "언제 연락할지 + 그 연락에서 한 번에 챙길 것 + 묶음 문구".
 * 지금 할 일 목록이 '할 일 하나하나'라면, 이것은 고객에게 한 번 연락할 때 무엇을 같이 말할지 묶어 준다.
 * 금액 · 계약 정보는 읽지 않는다(권한과 무관하게 고객에게 보낼 문구에 섞이지 않게).
 */
export function ClientFollowupPanel({ company, onClose, onLogContact }: { company: Company; onClose: () => void; onLogContact?: () => void }) {
  const st = useStore();
  const toast = useStore((s) => s.toast);
  const logAi = useStore((s) => s.logAiAction);
  const me = st.session?.userId ?? "u_admin";
  const contact = useContactStatus(company);
  const result = useMemo(() => clientFollowup({
    now: new Date(),
    company: { id: company.id, name: company.name, contactName: company.contactName },
    consultantName: st.users.find((u) => u.id === company.consultantId)?.name ?? "담당자",
    projects: st.projects.filter((p) => p.companyId === company.id),
    docRequests: st.docRequests.filter((d) => d.companyId === company.id),
    inquiries: st.inquiries.filter((i) => i.companyId === company.id),
    schedules: st.schedules.filter((s) => s.companyId === company.id),
    tasks: st.tasks.filter((t) => t.companyId === company.id),
    consultations: st.consultations.filter((x) => x.companyId === company.id),
    contact: { days: contact.days, cycle: contact.cycle, due: contact.due, lastHow: contact.last?.how, planned: contact.planned },
  }), [company, st.users, st.projects, st.docRequests, st.inquiries, st.schedules, st.tasks, st.consultations, contact]);
  const [text, setText] = useState(result.draft);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      logAi("AI 후속관리 추천 — 연락 문구 복사", { companyId: company.id, kind: "ai_client_followup" }, me);
      toast("문구를 복사했습니다. 카카오톡 · 문자 · 메일에 붙여넣어 보내세요.");
    } catch {
      toast("복사에 실패했습니다. 내용을 직접 선택해 복사해 주세요.", "error");
    }
  };

  return (
    <AiResultPanel
      action="client-followup"
      result={result}
      onClose={onClose}
      className="mb-3"
      actions={
        <>
          {onLogContact && <Button size="sm" variant="outline" icon={<PhoneCall size={14} />} onClick={onLogContact}>연락 기록</Button>}
          <Button size="sm" variant="accent" icon={<Copy size={14} />} onClick={copy} data-testid="ai-copy">문구 복사</Button>
        </>
      }
    >
      <div className="mt-2.5">
        <div className="mb-1 text-[0.78rem] font-bold text-ink-3">한 번에 보낼 안내 문구 (고쳐서 쓰세요)</div>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-48 bg-surface text-[0.86rem]" data-testid="ai-draft" />
      </div>
    </AiResultPanel>
  );
}
