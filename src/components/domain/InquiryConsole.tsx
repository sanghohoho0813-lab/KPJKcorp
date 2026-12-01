"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MessageSquare, Send, CheckCircle2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtDateTime, fmtRelative } from "@/lib/format";
import { inquiryReply } from "@/lib/ai-engines";
import { Badge, Button, Card, EmptyState, PageHeader, SegmentedControl, Textarea, Avatar, cx } from "@/components/ui/ui";
import { Confirm } from "@/components/ui/overlay";
import { AiActionButton, AiResultPanel } from "@/components/ai/AiAction";
import { InquiryStatusBadge } from "@/components/domain/domain";
import { useIsMobile } from "@/lib/hooks";

export function InquiryConsole({ embedded }: { embedded?: boolean }) {
  const st = useStore();
  const params = useSearchParams();
  const reply = useStore((s) => s.replyInquiry);
  const closeIq = useStore((s) => s.closeInquiry);
  const toast = useStore((s) => s.toast);
  const logAi = useStore((s) => s.logAiAction);
  const isMobile = useIsMobile();
  const focus = params.get("focus");
  const [filter, setFilter] = useState<"open" | "answered" | "all">(focus ? "all" : "open");
  const [selState, setSel] = useState<string | null>(focus);
  const [text, setText] = useState("");
  // AI 회신 초안 — 어느 문의에 대한 결과인지 함께 기억한다(다른 문의를 고르면 자동으로 닫힌다)
  const [aiFor, setAiFor] = useState<string | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const me = st.session?.role === "consultant" ? st.session.userId : undefined;

  const list = useMemo(() => st.inquiries.filter((i) => !me || i.assigneeId === me).filter((i) => filter === "all" ? true : filter === "open" ? i.status === "open" : i.status !== "open").sort((a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1) || b.createdAt.localeCompare(a.createdAt)), [st.inquiries, me, filter]);

  const sel = selState ?? (!isMobile ? list[0]?.id ?? null : null);

  const cur = st.inquiries.find((i) => i.id === sel);
  const curCompany = cur ? st.companies.find((c) => c.id === cur.companyId) : null;

  const send = () => {
    if (!cur || !text.trim()) return;
    reply(cur.id, text.trim(), st.session?.userId ?? "u_admin", st.session?.role ?? "admin");
    toast("답변이 등록되었습니다. 고객 Portal에 반영되고 알림이 전송되었습니다.");
    setText("");
  };
  const aiReply = useMemo(() => {
    if (!cur || aiFor !== cur.id) return null;
    return inquiryReply({
      now: new Date(),
      inquiry: cur,
      company: { name: curCompany?.name ?? "", contactName: curCompany?.contactName ?? "" },
      consultantName: st.users.find((u) => u.id === cur.assigneeId)?.name ?? "담당자",
      project: st.projects.find((p) => p.id === cur.projectId),
      docRequests: st.docRequests.filter((d) => d.companyId === cur.companyId && (!cur.projectId || !d.projectId || d.projectId === cur.projectId)),
      schedules: st.schedules.filter((x) => x.companyId === cur.companyId && (!cur.projectId || !x.projectId || x.projectId === cur.projectId)),
      results: st.results.filter((r) => r.companyId === cur.companyId && (!cur.projectId || r.projectId === cur.projectId)).sort((a, b) => b.sharedAt.localeCompare(a.sharedAt)),
    });
  }, [cur, aiFor, curCompany, st.users, st.projects, st.docRequests, st.schedules, st.results]);
  const applyReply = () => {
    if (!cur || !aiReply) return;
    setText(aiReply.draft);
    setConfirmOverwrite(false);
    setAiFor(null);
    logAi("AI 회신 초안 — 답변 칸에 넣기", { companyId: cur.companyId, kind: "ai_inquiry_reply" }, st.session?.userId ?? "u_admin");
    toast("답변 칸에 초안을 넣었습니다. 고친 뒤 '답변 등록'을 눌러야 고객에게 갑니다.");
  };

  const listPane = (
    <Card className="overflow-hidden">
      {list.length === 0 ? <EmptyState icon={<MessageSquare size={30} />} title="문의가 없습니다" /> : (
        <div className="divide-y divide-line">
          {list.map((iq) => {
            const c = st.companies.find((x) => x.id === iq.companyId);
            return (
              <button key={iq.id} onClick={() => setSel(iq.id)} className={cx("pressable block w-full px-4 py-3 text-left transition-colors hover:bg-surface-2/60", sel === iq.id && "bg-soft/40")}>
                <div className="flex items-center gap-2"><InquiryStatusBadge status={iq.status} /><Badge>{iq.category}</Badge><span className="ml-auto text-[0.75rem] text-ink-3">{fmtRelative(iq.createdAt)}</span></div>
                <div className="mt-1 truncate font-semibold">{iq.title}</div>
                <div className="text-[0.8rem] text-ink-3">{c?.name} · {st.projects.find((p) => p.id === iq.projectId)?.name ?? "-"}</div>
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );

  const detailPane = cur ? (
    <Card className="flex flex-col p-5">
      {isMobile && <button onClick={() => setSel(null)} className="mb-3 text-[0.85rem] font-semibold text-ink-2">← 목록</button>}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-4">
        <div>
          <div className="flex items-center gap-2"><InquiryStatusBadge status={cur.status} /><Badge>{cur.category}</Badge></div>
          <h2 className="mt-1.5 text-[1.15rem] font-bold">{cur.title}</h2>
          <div className="mt-0.5 text-[0.82rem] text-ink-3"><Link href={`/ax/clients/${cur.companyId}`} className="hover:text-accent">{curCompany?.name}</Link> · {st.projects.find((p) => p.id === cur.projectId)?.name ?? "-"} · 담당 {st.users.find((u) => u.id === cur.assigneeId)?.name}</div>
        </div>
        {cur.status === "answered" && <Button size="sm" variant="outline" icon={<CheckCircle2 size={14} />} onClick={() => { closeIq(cur.id, st.session?.userId ?? "u_admin"); toast("문의를 종료했습니다."); }}>종료</Button>}
      </div>
      <div className="flex-1 space-y-4 py-4">
        {cur.messages.map((m) => {
          const client = m.authorRole === "client";
          const author = st.users.find((u) => u.id === m.authorId);
          return (
            <div key={m.id} className={cx("flex gap-3", !client && "flex-row-reverse")}>
              <Avatar name={author?.name ?? "?"} size={34} className={client ? "bg-accent" : undefined} />
              <div className={cx("max-w-[85%] rounded-2xl px-4 py-3 text-[0.92rem] leading-relaxed", client ? "bg-surface-2" : "bg-soft/70")}>
                <div className="mb-1 text-[0.75rem] font-bold text-ink-3">{author?.name} {client ? "(고객)" : ""} · {fmtDateTime(m.createdAt)}</div>
                <div className="whitespace-pre-wrap">{m.body}</div>
              </div>
            </div>
          );
        })}
      </div>
      {cur.status !== "closed" && (
        <div className="border-t border-line pt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[0.85rem] font-semibold text-ink-2">답변 작성</span><AiActionButton action="inquiry-reply" pressed={!!aiReply} onClick={() => setAiFor(aiReply ? null : cur.id)} /></div>
          {aiReply && (
            <AiResultPanel
              action="inquiry-reply"
              result={aiReply}
              onClose={() => setAiFor(null)}
              className="mb-2"
              actions={<Button size="sm" variant="accent" data-testid="ai-apply" onClick={() => (text.trim() ? setConfirmOverwrite(true) : applyReply())}>답변 칸에 넣기</Button>}
            >
              <pre data-testid="ai-draft" className="mt-2.5 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-surface px-3 py-2 font-sans text-[0.85rem] text-ink-2">{aiReply.draft}</pre>
            </AiResultPanel>
          )}
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="고객에게 전달할 답변을 작성하세요. 등록 즉시 고객 Portal에 반영됩니다." />
          <div className="mt-2 flex justify-end"><Button variant="accent" icon={<Send size={15} />} onClick={send} disabled={!text.trim()}>답변 등록</Button></div>
          <Confirm open={confirmOverwrite} onClose={() => setConfirmOverwrite(false)} onConfirm={applyReply} title="답변 칸을 초안으로 바꿀까요?" desc="지금 적어 둔 답변은 지워지고 AI 회신 초안으로 바뀝니다." confirmText="바꾸기" />
        </div>
      )}
    </Card>
  ) : (
    <Card><EmptyState icon={<MessageSquare size={30} />} title="문의를 선택하세요" /></Card>
  );

  const filterBar = (
    <SegmentedControl size="sm" value={filter} onChange={(k) => { setFilter(k); if (isMobile) setSel(null); }} options={[{ key: "open", label: `미답변 ${st.inquiries.filter((i) => i.status === "open" && (!me || i.assigneeId === me)).length}` }, { key: "answered", label: "답변완료" }, { key: "all", label: "전체" }]} />
  );

  return (
    <div>
      {embedded
        ? <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><p className="text-[0.85rem] text-ink-2">고객 Portal 문의가 자동으로 이 큐에 등록됩니다. 답변하면 즉시 고객 화면에 반영됩니다.</p>{filterBar}</div>
        : <PageHeader title="문의 · 커뮤니케이션" desc="고객 Portal에서 들어온 문의가 자동으로 Queue에 등록됩니다. 답변하면 고객 Portal에 즉시 반영됩니다." actions={filterBar} />}
      {isMobile ? (sel ? detailPane : listPane) : <div className="grid gap-5 lg:grid-cols-[360px_1fr]">{listPane}{detailPane}</div>}
    </div>
  );
}

