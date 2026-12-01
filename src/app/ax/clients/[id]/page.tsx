"use client";

import { CancelDocRequestButton } from "@/components/domain/portal/CancelRequest";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Building2, ClipboardList, EyeOff, Lock, Landmark, CalendarDays, ChevronDown, ChevronRight, Eye, FileCheck2, FileText, ListPlus, Mail, PhoneCall, MapPin, MessageSquare, MessageSquareText, NotebookPen, Phone, Plus, RefreshCw, Sparkles, UserRound, Pencil, Archive, ArchiveRestore, UserPlus } from "lucide-react";
import { useStore } from "@/lib/store";
import { AxInsightButton } from "@/components/ai/AxInsight";
import { ConsultCheckRow } from "@/components/ai/ConsultCheck";
import { AiActionButton } from "@/components/ai/AiAction";
import { ClientFollowupPanel } from "@/components/ai/ClientFollowup";
import { useUi } from "@/lib/ui-store";
import { daysBetween, daysLate, fmtDate, fmtDateTime, fmtSize, relativeDay, fmtRelative, fmtTime } from "@/lib/format";
import { stageLabel } from "@/lib/stages";
import { OPP_STATUS } from "@/lib/services";
import type { DocumentRequest, Schedule } from "@/lib/types";
import { Badge, Button, Card, EmptyState, IconTile, KpiCard, SectionTitle, Stat, Tabs, cx } from "@/components/ui/ui";
import { ActivityFeed, DocStatusBadge, InquiryStatusBadge, ScheduleItem, StageBadge, StageProgressBar, DueText } from "@/components/domain/domain";
import { ReviewDocModal } from "@/components/domain/DocActions";
import { CompanyDocRequestModal, NewDocRequestModal, NewScheduleModal, NewTaskModal } from "@/components/domain/CreateModals";
import { ProposalPanel } from "@/components/domain/client/ProposalPanel";
import { GrowthRequests } from "@/components/domain/client/GrowthRequests";
import { ClientSelfRuns } from "@/components/domain/self/SelfAdmin";
import { CompanyModal, ProjectModal, useMay } from "@/components/domain/EntityModals";
import { UserModal } from "@/components/domain/UserModals";
import { Confirm } from "@/components/ui/overlay";
import { NewConsultationModal } from "@/components/domain/ConsultationModal";
import { ProfileCard } from "@/components/domain/client/ProfileCard";
import { FinancialsCard } from "@/components/domain/client/FinancialsCard";
import { CertificationsCard } from "@/components/domain/client/CertificationsCard";
import { VaultTab } from "@/components/domain/client/VaultTab";
import { WorkTab } from "@/components/domain/client/WorkTab";
import { JournalTab } from "@/components/domain/client/JournalTab";
import { MoneySection } from "@/components/domain/client/MoneySection";
import { PortalStatus, useCompanyAlerts, SEVERITY_LABEL } from "@/components/domain/client/PortalStatus";
import { CONSULT_AREA_LABEL, ENTITY_TYPES, companySummary, yearsSince } from "@/lib/company-options";
import { DOC_SOURCE_LABEL } from "@/lib/docparse";
import { shortCompanyName } from "@/lib/quick-task";
import { ContactLine, LogContactModal, useContactStatus, useMayLogContact } from "@/components/domain/ContactLog";
import { EXTRACT_METHOD_LABEL } from "@/lib/docextract";
import { PolicyDocsModal } from "@/components/domain/client/PolicyDocs";
import { ProgressReportModal } from "@/components/domain/client/ProgressReport";
import { RenewalModal } from "@/components/domain/client/Renewal";
import { Icon3D } from "@/components/domain/portal/Icon3D";

type TabKey = "overview" | "work" | "vault" | "docs" | "contract" | "consult" | "schedule" | "portal" | "journal" | "history";
const TAB_KEYS: TabKey[] = ["overview", "work", "vault", "docs", "contract", "consult", "schedule", "portal", "journal", "history"];

/** 아직 고객이 내기 전인 요청만 취소한다(낸 것은 검토에서 반려·완료로) */
const DOC_CANCELLABLE = ["planned", "requested", "revision"];

export default function ClientCardPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const st = useStore();
  const openDraft = useUi((s) => s.openDraft);
  const setPreview = useStore((s) => s.setPortalPreview);
  // ?tab=vault 처럼 바로 열 수 있다 (현황표·경고에서 들어올 때)
  const [tab, setTab] = useState<TabKey>(() => {
    const q = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab");
    return q && TAB_KEYS.includes(q as TabKey) ? (q as TabKey) : "overview";
  });
  const [reviewReq, setReviewReq] = useState<DocumentRequest | null>(null);
  const [newDoc, setNewDoc] = useState<string | null>(null);
  const [editCompany, setEditCompany] = useState(false);
  const [newProject, setNewProject] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [newAccount, setNewAccount] = useState(false);
  const archive = useStore((x) => x.archiveCompany);
  const toast = useStore((x) => x.toast);
  const me = useStore((x) => x.session?.userId) ?? "u_admin";
  const may = useMay();
  const [newConsult, setNewConsult] = useState(false);
  const [newSchedule, setNewSchedule] = useState(false);
  const [policyDocs, setPolicyDocs] = useState(false);
  const [report, setReport] = useState(false);
  const openReport = useCallback(() => setReport(true), []);
  // 갱신 준비 — 열 계약(없으면 창이 알아서 고른다). undefined 면 닫힘
  const [renew, setRenew] = useState<string | null>();
  const openRenew = useCallback((ct: string) => setRenew(ct), []);
  const [companyDoc, setCompanyDoc] = useState(false);
  const [newTask, setNewTask] = useState(false);
  // 휴대폰에서는 머리글의 번호·연락처 줄을 접어 둔다 — 열자마자 할 일이 보이게
  const [moreInfo, setMoreInfo] = useState(false);
  const [showAllTodo, setShowAllTodo] = useState(false);
  const [followup, setFollowup] = useState(false);

  const c = st.companies.find((x) => x.id === id);
  const alerts = useCompanyAlerts(c);
  const contact = useContactStatus(c);
  const mayLog = useMayLogContact();
  const [logContact, setLogContact] = useState(false);
  const now = new Date();
  const nowIso = now.toISOString();

  const data = useMemo(() => {
    if (!c) return null;
    const projects = st.projects.filter((p) => p.companyId === c.id).sort((a, b) => b.startDate.localeCompare(a.startDate));
    const active = projects.filter((p) => !["done", "aftercare"].includes(p.stage));
    const consultations = st.consultations.filter((x) => x.companyId === c.id).sort((a, b) => b.date.localeCompare(a.date));
    const contracts = st.contracts.filter((x) => x.companyId === c.id);
    const docs = st.docRequests.filter((x) => x.companyId === c.id);
    const missing = docs.filter((d) => d.status === "requested" || d.status === "revision");
    const waiting = docs.filter((d) => d.status === "submitted" || d.status === "reviewing");
    const schedules = st.schedules.filter((x) => x.companyId === c.id).sort((a, b) => a.start.localeCompare(b.start));
    const upcoming = schedules.filter((s) => s.start >= nowIso);
    const inquiries = st.inquiries.filter((x) => x.companyId === c.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const results = st.results.filter((x) => x.companyId === c.id).sort((a, b) => b.sharedAt.localeCompare(a.sharedAt));
    const activities = st.activities.filter((x) => x.companyId === c.id);
    const opps = st.opportunities.filter((x) => x.companyId === c.id && x.status !== "dropped").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const consultant = st.users.find((u) => u.id === c.consultantId);
    return { projects, active, consultations, contracts, docs, missing, waiting, schedules, upcoming, inquiries, results, activities, opps, consultant };
  }, [c, st, nowIso]);

  if (!c || !data) {
    return (
      <Card>
        <EmptyState icon={<Building2 size={32} />} title="기업을 찾을 수 없습니다" action={<Button variant="outline" onClick={() => router.push("/ax/clients")}>기업고객 목록</Button>} />
      </Card>
    );
  }
  const { projects, active, consultations, contracts, docs, missing, waiting, schedules, upcoming, inquiries, results, activities, opps, consultant } = data;
  const hasSigned = contracts.some((x) => x.status === "signed");
  const openIq = inquiries.filter((i) => i.status === "open");

  // 지금 할 일 — 이 기업에서 처리할 것을 한 목록으로 (마감·만료·연체 경고 + 자료·문의·업무·일정). 급한 것부터.
  const actions: { text: string; detail?: string; href?: string; onClick?: () => void; tone: "error" | "warning" | "info" }[] = [];
  for (const a of alerts) actions.push({ text: a.title, detail: a.detail ? `${a.detail} · ${SEVERITY_LABEL[a.severity]}` : SEVERITY_LABEL[a.severity], onClick: () => setTab(a.tab === "money" ? (may("finance.view") ? "contract" : "overview") : a.tab), tone: a.severity === "critical" ? "error" : a.severity === "warning" ? "warning" : "info" });
  for (const d of missing) actions.push({ text: `${d.name} ${daysBetween(d.dueDate, nowIso) > 0 ? "기한 초과 — 재요청" : "제출 대기"}`, onClick: () => setReviewReq(d), tone: daysBetween(d.dueDate, nowIso) > 0 ? "error" : "warning" });
  for (const d of waiting) actions.push({ text: `${d.name} 검토 필요`, onClick: () => setReviewReq(d), tone: "info" });
  for (const i of openIq) actions.push({ text: `문의 답변: ${i.title}`, href: `/ax/inquiries?focus=${i.id}`, tone: "error" });
  // 이 기업 업무 중 오늘까지 해야 할 것 (누가 맡았든 — 기업 단위로 놓치지 않게)
  // 자료 도착 · 문의로 자동 생긴 업무는 위의 "검토 필요" · "문의 답변" 줄과 같은 일이다 — 두 번 보이지 않게 뺀다
  const dupOfAbove = (t: (typeof st.tasks)[number]) => t.source === "auto" && ((t.type === "자료검토" && waiting.length > 0) || (t.type === "문의응대" && openIq.length > 0));
  const dueTasks = st.tasks.filter((t) => t.companyId === c.id && (t.status === "todo" || t.status === "doing") && daysLate(t.dueDate, nowIso) >= 0 && !dupOfAbove(t)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  for (const t of dueTasks.slice(0, 4)) {
    const late = daysLate(t.dueDate, nowIso) > 0;
    const who = st.users.find((u) => u.id === t.assigneeId)?.name;
    actions.push({ text: `업무: ${stripCompany(t.title, c.name)}`, detail: `${late ? `기한 ${daysLate(t.dueDate, nowIso)}일 지남` : "오늘까지"}${who ? ` · ${who}` : ""}`, href: "/ax/tasks", tone: late ? "error" : "warning" });
  }
  if (upcoming[0]) actions.push({ text: `${relativeDay(upcoming[0].start)} ${fmtTime(upcoming[0].start)} ${upcoming[0].title}`, href: "/ax/schedule", tone: "info" });
  // 연락 공백 — 이미 연락 업무가 잡혀 있으면 위 '업무' 줄로 보인다
  if (mayLog && contact.due && contact.last && !st.tasks.some((t) => t.companyId === c.id && t.type === "후속연락" && (t.status === "todo" || t.status === "doing")))
    actions.push({ text: `연락 ${contact.days}일 없음 — 연락하고 기록하기`, detail: `마지막: ${fmtDate(contact.last.at)} ${contact.last.how} · 기준 ${contact.cycle}일`, onClick: () => setLogContact(true), tone: "warning" });
  const toneRank = { error: 0, warning: 1, info: 2 } as const;
  actions.sort((a, b) => toneRank[a.tone] - toneRank[b.tone]);

  const unpaid = st.payments.filter((x) => x.companyId === c.id && !x.receivedAt).length;
  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "overview", label: "Overview" },
    { key: "work", label: "진행 업무", count: projects.filter((p) => !p.archived).length },
    { key: "vault", label: "서류함", count: st.companyFiles.filter((f) => f.companyId === c.id).length },
    { key: "docs", label: "요청자료", count: docs.length },
    // 계약 금액 · 수금은 회사 매출 정보 — 대표만
    ...(may("finance.view") ? [{ key: "contract" as TabKey, label: "계약 · 수금", count: unpaid || contracts.length }] : []),
    { key: "consult", label: "상담", count: consultations.length },
    { key: "schedule", label: "일정", count: upcoming.length },
    { key: "portal", label: "고객 플랫폼", count: openIq.length || undefined },
    { key: "journal", label: "업무 일기", count: st.journal.filter((j) => j.companyId === c.id).length },
    { key: "history", label: "History", count: activities.length },
  ];

  return (
    <div className="space-y-5">
      {/* PC 는 위 위치 표시(기업고객 › 상세)가 돌아가기 역할 — 휴대폰에서만 */}<Link href="/ax/clients" className="link-more lg:hidden"><ArrowLeft size={16} /> 기업고객</Link>

      {/* Header — SIGNATURE 01 Enterprise Client Card */}
      <Card className="p-5 md:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <span className="tnum flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-shell text-[1.2rem] font-black text-white">{c.code}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[1.6rem] font-bold md:text-[1.85rem]">{c.name}</h1>
                {c.sample && <Badge tone="info">샘플</Badge>}
                {c.archived && <Badge tone="neutral">보관됨</Badge>}
                {active[0] && <StageBadge stage={active[0].stage} />}
              </div>
              <div className={cx("mt-1 text-[0.9rem] text-ink-2", !moreInfo && "line-clamp-2 sm:line-clamp-none")}>
                {/* 항목마다 한 덩어리 — 줄이 바뀌어도 번호가 "110111-" / "0918646"처럼 쪼개지지 않게 */}
                {([
                  ENTITY_TYPES.find((t) => t.key === c.entityType)?.label,
                  ...companySummary(c).split(" · "),
                  c.bizNo && `사업자번호 ${c.bizNo}`,
                  c.corpNo && `법인번호 ${c.corpNo}`,
                  c.establishedAt && `설립 ${c.establishedAt.slice(0, 4)}년 (업력 ${yearsSince(c.establishedAt)}년)`,
                ].filter(Boolean) as string[]).map((x, i) => <span key={x}>{i > 0 && " · "}<span className="whitespace-nowrap">{x}</span></span>)}
                {!c.entityType && !companySummary(c) && !c.bizNo && !c.corpNo && !c.establishedAt && "기본 정보가 아직 없습니다 — 기업정보 수정에서 서류를 올리면 채워집니다."}
              </div>
              <div className="mt-1.5 text-[0.85rem]"><ContactLine status={contact} icon3d /></div>
              {(c.bizCategory || c.bizItem) && <div className="mt-0.5 text-[0.82rem] text-ink-3">업태 {c.bizCategory ?? "-"} · 종목 {c.bizItem ?? "-"}{c.bizItemsExtra ? <span title={c.bizItemsExtra}> · 외 업태 {c.bizItemsExtra.split("\n").filter(Boolean).length}개</span> : null}{c.capital ? ` · 자본금 ${c.capital.toLocaleString("ko-KR")}원` : ""}</div>}
              {(c.interests?.length || c.leadSource) ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {(c.interests ?? []).map((k) => <Badge key={k} tone="accent">{CONSULT_AREA_LABEL[k] ?? k}</Badge>)}
                  {c.leadSource && <Badge tone="neutral">유입 · {c.leadSource}</Badge>}
                </div>
              ) : null}
              <div className={cx("mt-3 grid-cols-1 gap-x-6 gap-y-1.5 text-[0.85rem] sm:grid sm:grid-cols-2 md:grid-cols-3", moreInfo ? "grid" : "hidden")} data-testid="client-contact">
                <span className="flex items-center gap-1.5 text-ink-2"><UserRound size={14} className="shrink-0 text-ink-3" /> <span className="shrink-0">대표</span> <b className="text-ink">{c.ceo}</b></span>
                <span className="flex items-center gap-1.5 text-ink-2"><UserRound size={14} className="shrink-0 text-ink-3" /> <span className="shrink-0">담당자</span> <b className="text-ink">{c.contactName} {c.contactTitle}</b></span>
                <span className="flex items-center gap-1.5 text-ink-2"><Phone size={14} className="text-ink-3" /> {c.contactPhone || <span className="text-ink-3">연락처 없음</span>}{c.companyPhone ? <span className="text-ink-3"> · 대표 {c.companyPhone}</span> : null}</span>
                <span className="flex items-center gap-1.5 text-ink-2"><Mail size={14} className="text-ink-3" /> {c.contactEmail || <span className="text-ink-3">이메일 없음</span>}</span>
                <span className="flex items-center gap-1.5 text-ink-2"><MapPin size={14} className="text-ink-3" /> {c.address || c.region || <span className="text-ink-3">주소 없음</span>}</span>
                <span className="flex items-center gap-1.5 text-ink-2"><CalendarDays size={14} className="text-ink-3" /> 최초 상담 {fmtDate(c.firstConsultDate, { year: true })}</span>
                {c.website && <span className="flex items-center gap-1.5 text-ink-2"><ChevronRight size={14} className="text-ink-3" /> {c.website}</span>}
                {c.docs && (Object.keys(c.docs) as (keyof typeof c.docs)[]).some((k) => c.docs?.[k]) && (
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2 sm:col-span-2 md:col-span-3">
                    {(Object.keys(c.docs) as (keyof typeof c.docs)[]).map((k) => { const d = c.docs?.[k]; if (!d) return null; return (
                      <span key={k} className="flex items-center gap-1.5"><FileCheck2 size={14} className="shrink-0 text-success" /> {DOC_SOURCE_LABEL[k]} 확인 <span className="text-ink-3">· {fmtDate(d.readAt, { year: true })} · {EXTRACT_METHOD_LABEL[d.method]}</span></span>
                    ); })}
                  </span>
                )}
              </div>
              <button type="button" onClick={() => setMoreInfo((v) => !v)} aria-expanded={moreInfo} className="pressable mt-1 inline-flex min-h-10 items-center gap-1 rounded-lg text-[0.85rem] font-semibold text-ink-2 sm:hidden">
                {moreInfo ? "접기" : "연락처 · 번호 · 주소 보기"} <ChevronDown size={15} className={cx("transition-transform", moreInfo && "rotate-180")} />
              </button>
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-2 lg:items-end">
            <div className={cx("items-center gap-2 self-start rounded-xl bg-surface-2 px-3 py-2 text-[0.85rem] lg:self-auto", moreInfo ? "flex" : "hidden sm:flex")}><span className="text-ink-3">담당 컨설턴트</span><b>{consultant?.name} {consultant?.title}</b></div>
            {/* 휴대폰: 관리 버튼을 한 줄로 밀어 보기 (세 줄로 쌓이면 할 일이 화면 밖으로 밀린다) */}
            <div className="hide-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 lg:justify-end [&>*]:shrink-0">
              {may("company.update") && <Button size="sm" variant="outline" icon={<Pencil size={15} />} onClick={() => setEditCompany(true)}>기업정보 수정</Button>}
              {may("company.archive") && (
                c.archived
                  ? <Button size="sm" variant="outline" icon={<ArchiveRestore size={15} />} onClick={() => { archive(c.id, false, me); toast("보관을 해제했습니다."); }}>보관 해제</Button>
                  : <Button size="sm" variant="ghost" icon={<Archive size={15} />} onClick={() => setConfirmArchive(true)}>보관</Button>
              )}
              {may("project.create") && <Button size="sm" variant="outline" icon={<Plus size={15} />} onClick={() => setNewProject(true)}>프로젝트 등록</Button>}
              <Button size="sm" variant="outline" icon={<Eye size={15} />} onClick={() => { setPreview(c.id); router.push("/portal"); }}>고객 화면 보기</Button>
              <AxInsightButton topic="client" />
              <Button size="sm" variant="outline" icon={<MessageSquareText size={15} />} onClick={() => openDraft({ kind: "progress_update", ctx: { companyName: c.name, contactName: c.contactName, consultantName: consultant?.name, stage: active[0] ? stageLabel(active[0].stage) : "-", note: upcoming[0]?.title } })}>진행 안내 초안</Button>
            </div>
          </div>
        </div>
        {(() => {
          const acct = st.users.find((u) => u.role === "client" && u.companyId === c.id);
          if (acct && acct.active !== false) return null;
          return (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-[0.85rem] text-warning">
              <UserPlus size={16} className="shrink-0" />
              <span className="min-w-0 flex-1">
                {acct ? <><b>담당자 Portal 계정이 사용 중지 상태입니다.</b> 고객이 로그인할 수 없습니다.</> : <><b>담당자 Portal 계정이 없습니다.</b> 계정을 만들어야 고객이 진행상황을 보고 자료를 제출할 수 있습니다.</>}
              </span>
              {may("user.manage")
                ? (acct
                    ? <Link href="/ax/settings" className="pressable shrink-0 rounded-lg bg-warning px-3 py-1.5 text-[0.82rem] font-semibold text-white">설정에서 처리</Link>
                    : <button onClick={() => setNewAccount(true)} className="pressable shrink-0 rounded-lg bg-warning px-3 py-1.5 text-[0.82rem] font-semibold text-white">계정 만들기</button>)
                : <span className="shrink-0 text-[0.8rem]">대표 계정에서 처리</span>}
            </div>
          );
        })()}
        {c.memo && <div className="mt-4 rounded-xl bg-soft/50 px-4 py-3 text-[0.88rem] text-ink-2"><b className="text-ink">메모</b> · {c.memo}</div>}
      </Card>

      {/* 빠른 작업 — 이 기업에서 가장 자주 하는 일. 탭을 옮기지 않고 바로 창이 열린다 (기업은 미리 채워진다) */}
      <div className="hide-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5" data-testid="client-quick-actions">
        {mayLog && <QuickAction icon={<PhoneCall size={16} />} label="연락함" onClick={() => setLogContact(true)} />}
        {may("task.create") && <QuickAction icon={<ListPlus size={16} />} label="업무 추가" onClick={() => setNewTask(true)} />}
        {may("consultation.create") && <QuickAction icon={<NotebookPen size={16} />} label="상담 기록" onClick={() => setNewConsult(true)} />}
        {may("doc.request") && <QuickAction icon={<FileText size={16} />} label="자료 요청" onClick={() => (active[0] ? setNewDoc(active[0].id) : setCompanyDoc(true))} />}
        {may("doc.request") && <QuickAction icon={<Landmark size={16} />} label="정책자금 서류" onClick={() => setPolicyDocs(true)} />}
        {may("schedule.create") && <QuickAction icon={<CalendarDays size={16} />} label="일정 등록" onClick={() => setNewSchedule(true)} />}
        {may("notice.write") && <QuickAction icon={<ClipboardList size={16} />} label="경과 보고" onClick={() => setReport(true)} />}
        {may("notice.write") && hasSigned && <QuickAction icon={<RefreshCw size={16} />} label="갱신 준비" onClick={() => setRenew(null)} />}
        <QuickAction icon={<MessageSquareText size={16} />} label="업무 일기" onClick={() => setTab("journal")} />
        {c.contactPhone && <a href={`tel:${c.contactPhone.replace(/[^0-9+]/g, "")}`} onClick={() => { if (mayLog) setLogContact(true); }} className="pressable flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-[0.88rem] font-semibold text-ink-2 hover:border-accent hover:text-ink md:hidden"><Phone size={16} className="text-accent" />전화</a>}
      </div>

      {/* Quick status */}
      {/* 휴대폰에서는 아래 "지금 할 일"이 같은 내용을 더 구체적으로 보여 준다 */}
      <div className="kpi-row hidden grid-cols-2 gap-3 md:grid md:grid-cols-4">
        <KpiCard label="진행 프로젝트" value={active.length} sub={active[0]?.name ?? "없음"} icon={<Icon3D name="ax-doc" size="2.1rem" />} />
        <KpiCard label="자료 미제출 · 검토대기" value={<>{missing.length}<span className="text-[1rem] text-ink-3"> / {waiting.length}</span></>} sub={missing.some((d) => daysBetween(d.dueDate, nowIso) > 0) ? "기한 초과 있음" : "기한 내"} tone={missing.some((d) => daysBetween(d.dueDate, nowIso) > 0) ? "error" : undefined} icon={<Icon3D name="ax-files" size="2.1rem" />} />
        <KpiCard label="다음 일정" value={upcoming[0] ? fmtDate(upcoming[0].start) : "-"} sub={upcoming[0]?.title ?? "예정 일정 없음"} icon={<Icon3D name="ax-deadline" size="2.1rem" />} />
        <KpiCard label="최근 문의" value={inquiries.length} sub={openIq.length ? `답변 대기 ${openIq.length}건` : "답변 대기 없음"} tone={openIq.length ? "error" : undefined} icon={<Icon3D name="ax-talk" size="2.1rem" />} />
      </div>

      <Tabs tabs={tabs} value={tab} onChange={setTab} id="tut-client-tabs" />

      {tab === "overview" && (
        <div className="grid gap-5 xl:grid-cols-[1fr_1.3fr] xl:items-start">
          {/* 왼쪽(휴대폰은 맨 위): 이 기업에서 지금 할 일 · 최근 고객 활동 */}
          <div className="space-y-5">
            <Card className="p-5" id="client-todo">
              {/* 좁은 휴대폰 · 큰 글씨에서는 AI 버튼이 제목 아래 줄로 내려간다(제목 줄이 화면 밖으로 밀리지 않게) */}
              <SectionTitle className="flex-wrap gap-y-2" action={<span className="flex items-center gap-2">{actions.length ? <span className="text-[0.8rem] font-semibold text-ink-3">{actions.length}건</span> : null}<AiActionButton action="client-followup" pressed={followup} onClick={() => setFollowup((v) => !v)} /></span>}>지금 할 일</SectionTitle>
              {followup && <ClientFollowupPanel company={c} onClose={() => setFollowup(false)} onLogContact={mayLog ? () => setLogContact(true) : undefined} />}
              {actions.length === 0 ? <div className="text-[0.9rem] text-success">지금 처리할 일이 없습니다. 마감·자료·문의·업무가 생기면 여기에 모입니다.</div> : (
                <div className="space-y-1.5">
                  {actions.slice(0, showAllTodo ? undefined : 7).map((a, i) => {
                    const cls = `pressable flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[0.88rem] font-semibold ${a.tone === "error" ? "bg-error-bg text-error" : a.tone === "warning" ? "bg-warning-bg text-warning" : "bg-info-bg text-info"}`;
                    const body = <><span className="min-w-0 flex-1"><span className="block">{a.text}</span>{a.detail && <span className="block text-[0.75rem] font-medium opacity-80">{a.detail}</span>}</span><ChevronRight size={15} className="shrink-0" /></>;
                    return a.href ? <Link key={i} href={a.href} className={cls}>{body}</Link> : <button key={i} onClick={a.onClick} className={cls}>{body}</button>;
                  })}
                  {actions.length > 7 && <button type="button" onClick={() => setShowAllTodo((v) => !v)} className="pressable w-full rounded-xl py-1.5 text-[0.82rem] font-semibold text-ink-3 hover:text-ink">{showAllTodo ? "접기" : `${actions.length - 7}건 더 보기`}</button>}
                </div>
              )}
            </Card>
            <Card className="p-5">
              <SectionTitle>최근 고객 활동</SectionTitle>
              <ActivityFeed items={activities.filter((a) => a.actorRole === "client")} limit={4} />
            </Card>
          </div>
          <div className="space-y-5">
            <Card className="p-5">
              <SectionTitle>현재 진행 프로젝트</SectionTitle>
              {active.length === 0 ? <div className="text-[0.9rem] text-ink-3">진행 중 프로젝트가 없습니다.</div> : active.map((p) => (
                <Link key={p.id} href={`/ax/projects/${p.id}`} className="card card-hover mb-3 block p-4 last:mb-0">
                  <div className="flex items-center justify-between gap-2"><span className="font-bold">{p.name}</span><StageBadge stage={p.stage} /></div>
                  <div className="mt-1 text-[0.82rem] text-ink-2">{p.description}</div>
                  <StageProgressBar stage={p.stage} className="mt-3" />
                  <div className="mt-2 flex justify-between text-[0.78rem] text-ink-3"><span>시작 {fmtDate(p.startDate)}</span><span>마감 {fmtDate(p.dueDate)} ({relativeDay(p.dueDate)})</span></div>
                </Link>
              ))}
            </Card>
            {opps.length > 0 && (
              <Card className="p-5">
                <SectionTitle action={<Link href="/ax/opportunities?tab=pipeline" className="link-more">기회 →</Link>}>매출기회</SectionTitle>
                <div className="divide-y divide-line">
                  {opps.map((o) => (
                    // 한 줄에 다 넣으면 좁은 화면에서 서비스명이 먼저 잘린다 — 이름이 가장 중요한 정보다.
                    <div key={o.id} className="py-2.5">
                      <div className="flex items-center gap-2">
                        <Badge tone={OPP_STATUS[o.status].tone}>{OPP_STATUS[o.status].label}</Badge>
                        <span className="min-w-0 flex-1 font-semibold">{o.serviceName}</span>
                      </div>
                      <div className="mt-0.5 pl-0.5 text-[0.78rem] text-ink-3">{o.source === "portal_interest" || o.source === "portal_request" ? "고객 발신" : o.source === "rule" ? "규칙 발견" : "내부"} · {fmtRelative(o.updatedAt)}</div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
            <Card className="p-5">
              <SectionTitle>최근 상담 요약</SectionTitle>
              {consultations[0] ? (
                <div>
                  <div className="text-[0.82rem] text-ink-3">{fmtDateTime(consultations[0].date)} · {consultations[0].type} · {consultations[0].channel} · {st.users.find((u) => u.id === consultations[0].consultantId)?.name}</div>
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[0.9rem]">{consultations[0].summary.core.map((x) => <li key={x}>{x}</li>)}</ul>
                  <div className="mt-2 text-[0.85rem] text-ink-2"><b>다음 Action:</b> {consultations[0].summary.nextAction}</div>
                  <div className="mt-3"><ConsultCheckRow cs={consultations[0]} /></div>
                </div>
              ) : <div className="text-[0.9rem] text-ink-3">상담 기록이 없습니다.</div>}
            </Card>
          </div>
        </div>
      )}
      {/* 회사 정보 — 신청서에 옮겨 적을 번호 · 재무 · 인증. 할 일 아래에 둔다 */}
      {tab === "overview" && (
        <div className="space-y-5" id="client-profile">
          <ProfileCard company={c} />
          <FinancialsCard key={c.id} company={c} />
          <CertificationsCard key={`cert-${c.id}`} company={c} />
        </div>
      )}

      {tab === "consult" && (
        <div className="space-y-3">
          <InternalOnly />
          <div className="flex justify-end">
            <Button variant="accent" icon={<Plus size={15} />} onClick={() => setNewConsult(true)}>상담 기록 작성</Button>
          </div>
          {consultations.length === 0 && <Card><EmptyState icon={<FileText size={30} />} title="상담 기록이 없습니다" desc="상담이 끝나면 바로 기록해 두면 다음 담당자도 같은 맥락에서 이어갈 수 있습니다." /></Card>}
          {consultations.map((cs) => (
            <Card key={cs.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><Badge tone="info">{cs.type}</Badge><Badge>{cs.channel}</Badge><span className="text-[0.85rem] text-ink-2">{fmtDateTime(cs.date)} · {st.users.find((u) => u.id === cs.consultantId)?.name}</span></div>
              </div>
              <p className="mt-3 text-[0.9rem] leading-relaxed text-ink-2">{cs.notes}</p>
              <div className="mt-4 grid gap-4 rounded-xl bg-surface-2 p-4 text-[0.85rem] md:grid-cols-2">
                <SummaryBlock title="핵심 내용" items={cs.summary.core} />
                <SummaryBlock title="고객 요구사항" items={cs.summary.requirements} />
                <SummaryBlock title="약속사항" items={cs.summary.promises} />
                <SummaryBlock title="필요한 자료" items={cs.summary.documents} />
                <div className="md:col-span-2"><span className="font-bold text-ink">다음 Action</span> · {cs.summary.nextAction}</div>
              </div>
              <div className="mt-3"><ConsultCheckRow cs={cs} /></div>
            </Card>
          ))}
        </div>
      )}

      {tab === "work" && <WorkTab company={c} />}
      {tab === "vault" && <VaultTab company={c} />}
      {tab === "journal" && <><InternalOnly /><JournalTab company={c} /></>}

      {tab === "contract" && may("finance.view") && (
        <>
        <InternalOnly />
        <MoneySection company={c} />
        <div className="mt-4 mb-2 text-[0.95rem] font-bold">계약</div>
        <div className="space-y-2 lg:hidden">
          {contracts.map((ct) => (
            <div key={ct.id} className="card p-4">
              <div className="flex items-center gap-2"><span className="truncate font-bold">{ct.title}</span><Badge tone={ct.status === "signed" ? "success" : ct.status === "sent" ? "warning" : "neutral"}>{ct.status === "signed" ? "서명 완료" : ct.status === "sent" ? "서명 대기" : "초안"}</Badge></div>
              <div className="mt-1 truncate text-[0.85rem] text-ink-2">{ct.scope}</div>
              <div className="mt-2 flex flex-wrap gap-x-3 text-[0.78rem] text-ink-3"><span>{ct.period}</span><span>송부 {ct.sentAt ? fmtDate(ct.sentAt) : "-"}</span><span>서명 {ct.signedAt ? fmtDate(ct.signedAt) : "-"}</span>{ct.endDate && <span>종료 {fmtDate(ct.endDate)}</span>}</div>
              {ct.status === "signed" && may("notice.write") && <Button size="sm" variant="outline" className="mt-3" icon={<RefreshCw size={14} />} onClick={() => setRenew(ct.id)}>갱신 준비</Button>}
            </div>
          ))}
          {contracts.length === 0 && <div className="rounded-xl border border-dashed border-line-2 py-8 text-center text-[0.85rem] text-ink-3">계약 기록이 없습니다.</div>}
        </div>
        {/* 칸을 줄였다(프로젝트 · 범위는 계약명 아래 줄로) — 1024~1280px 창에서 표가 화면을 밀어냈다. 그래도 좁으면 표만 옆으로 민다 */}
        <Card className="hidden overflow-x-auto lg:block">
          <table className="tbl">
            <thead><tr><th>계약</th><th>상태</th><th>기간</th><th>서명일</th><th>종료일</th><th /></tr></thead>
            <tbody>
              {contracts.map((ct) => (
                <tr key={ct.id}>
                  <td>
                    <div className="font-semibold">{ct.title}</div>
                    <div className="text-[0.82rem] text-ink-2">{[st.projects.find((p) => p.id === ct.projectId)?.name, ct.scope.split("\n")[0]].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="whitespace-nowrap"><Badge tone={ct.status === "signed" ? "success" : ct.status === "sent" ? "warning" : "neutral"}>{ct.status === "signed" ? "서명 완료" : ct.status === "sent" ? "서명 대기" : "초안"}</Badge></td>
                  <td className="whitespace-nowrap">{ct.period}</td>
                  <td className="tnum whitespace-nowrap">{ct.signedAt ? fmtDate(ct.signedAt) : <span className="text-ink-3">{ct.sentAt ? `송부 ${fmtDate(ct.sentAt)}` : "-"}</span>}</td>
                  <td className="tnum whitespace-nowrap">{ct.endDate ? fmtDate(ct.endDate) : <span className="text-ink-3">-</span>}</td>
                  <td className="whitespace-nowrap text-right">{ct.status === "signed" && may("notice.write") && <Button size="sm" variant="outline" icon={<RefreshCw size={14} />} onClick={() => setRenew(ct.id)}>갱신 준비</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        </>
      )}

      {tab === "docs" && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <span className="font-bold">요청자료 {docs.length}건</span>
            <Button size="sm" variant="accent" icon={<Plus size={15} />} onClick={() => (active[0] ? setNewDoc(active[0].id) : setCompanyDoc(true))}>자료 요청</Button>
          </div>
          <div className="divide-y divide-line lg:hidden">
            {docs.map((d) => (
              <div key={d.id} className="flex items-start">
              <button onClick={() => setReviewReq(d)} className="pressable block min-w-0 flex-1 px-4 py-3 text-left">
                <div className="flex items-center gap-2"><DocStatusBadge status={d.status} /><span className="truncate font-semibold">{d.name}</span></div>
                <div className="mt-1 truncate text-[0.82rem] text-ink-2">{st.projects.find((p) => p.id === d.projectId)?.name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[0.78rem] text-ink-3">
                  <DueText iso={d.dueDate} pending={d.status === "requested" || d.status === "revision"} />
                  <span>담당 {st.users.find((u) => u.id === d.assigneeId)?.name}</span>
                </div>
              </button>
              {DOC_CANCELLABLE.includes(d.status) && <CancelDocRequestButton id={d.id} name={d.name} className="mr-2 mt-2.5" />}
              </div>
            ))}
            {docs.length === 0 && <div className="py-8 text-center text-[0.85rem] text-ink-3">요청자료가 없습니다.</div>}
          </div>
          <div className="hidden lg:block">
            <table className="tbl">
              <thead><tr><th>자료명</th><th>프로젝트</th><th>상태</th><th>제출기한</th><th>제출일</th><th>파일</th><th>담당</th><th></th></tr></thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id} className="row-clickable" onClick={() => setReviewReq(d)}>
                    <td className="font-semibold">{d.name}</td>
                    <td className="text-ink-2">{st.projects.find((p) => p.id === d.projectId)?.name}</td>
                    <td><DocStatusBadge status={d.status} /></td>
                    <td className="nowrap"><DueText iso={d.dueDate} pending={d.status === "requested" || d.status === "revision"} /></td>
                    <td className="tnum">{d.submittedAt ? fmtDate(d.submittedAt) : "-"}</td>
                    <td className="text-ink-2">{d.files.length ? `${d.files[d.files.length - 1].fileName} (${fmtSize(d.files[d.files.length - 1].size)})` : "-"}</td>
                    <td>{st.users.find((u) => u.id === d.assigneeId)?.name}</td>
                    <td className="w-px whitespace-nowrap">{DOC_CANCELLABLE.includes(d.status) && <CancelDocRequestButton id={d.id} name={d.name} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "schedule" && (
        <Card className="p-5">
          <SectionTitle action={<Button size="sm" variant="outline" icon={<Plus size={15} />} onClick={() => setNewSchedule(true)}>일정 등록</Button>}>일정</SectionTitle>
          <p className="-mt-1 mb-3 text-[0.82rem] text-ink-3"><b className="text-ink-2">고객에게 보이기</b>를 누르면 고객 화면 일정에 &ldquo;미팅 예정&rdquo;으로 바로 올라가고 알림이 갑니다.</p>
          {schedules.length === 0 ? <div className="text-ink-3">등록된 일정이 없습니다.</div> : (
            <>
              <div className="mb-1 text-[0.78rem] font-bold text-ink-3">예정</div>
              <div className="divide-y divide-line">{upcoming.map((s) => <div key={s.id} className="flex items-center gap-2"><div className="min-w-0 flex-1"><ScheduleItem s={s} /></div><PortalVisibleToggle s={s} /></div>)}</div>
              {schedules.filter((s) => s.start < nowIso).length > 0 && (
                <>
                  <div className="mb-1 mt-5 text-[0.78rem] font-bold text-ink-3">지난 일정</div>
                  <div className="divide-y divide-line opacity-70">{schedules.filter((s) => s.start < nowIso).reverse().map((s) => <ScheduleItem key={s.id} s={s} />)}</div>
                </>
              )}
            </>
          )}
        </Card>
      )}

      {tab === "portal" && <PortalStatus company={c} onMakeAccount={may("user.manage") ? () => setNewAccount(true) : undefined} />}
      {tab === "portal" && <div className="mt-4"><GrowthRequests company={c} /></div>}
      {tab === "portal" && <div className="mt-4"><ClientSelfRuns company={c} /></div>}
      {tab === "portal" && <div className="mt-4"><ProposalPanel company={c} /></div>}
      {tab === "portal" && (
        <div className="mt-4 space-y-3">
          <div className="text-[0.95rem] font-bold">고객 문의 {inquiries.length}</div>
          {inquiries.length === 0 && <Card><EmptyState icon={<MessageSquare size={30} />} title="문의가 없습니다" /></Card>}
          {inquiries.map((iq) => (
            <Link key={iq.id} href={`/ax/inquiries?focus=${iq.id}`} className="card card-hover block p-5">
              <div className="flex flex-wrap items-center gap-2"><InquiryStatusBadge status={iq.status} /><Badge>{iq.category}</Badge><span className="font-bold">{iq.title}</span></div>
              <div className="mt-1.5 line-clamp-2 text-[0.88rem] text-ink-2">{iq.messages[0]?.body}</div>
              <div className="mt-1.5 text-[0.78rem] text-ink-3">{fmtDateTime(iq.createdAt)} · 메시지 {iq.messages.length}</div>
            </Link>
          ))}
        </div>
      )}

      {tab === "portal" && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="text-[0.95rem] font-bold md:col-span-2">고객에게 공유한 결과자료 {results.length}</div>
          {results.length === 0 && <Card className="md:col-span-2"><EmptyState icon={<FileCheck2 size={30} />} title="공유된 결과자료가 없습니다" /></Card>}
          {results.map((r) => (
            <Card key={r.id} className="flex items-start gap-3 p-4">
              <IconTile color="var(--mod-evidence)"><FileCheck2 size={18} /></IconTile>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2"><span className="truncate font-bold">{r.name}</span><Badge>{r.kind}</Badge></div>
                <div className="mt-0.5 text-[0.82rem] text-ink-2">{r.description}</div>
                <div className="mt-1 text-[0.75rem] text-ink-3">{st.projects.find((p) => p.id === r.projectId)?.name} · {fmtDate(r.sharedAt)} · {fmtSize(r.size)} · {st.users.find((u) => u.id === r.sharedBy)?.name}</div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === "history" && (
        <Card className="p-5">
          <SectionTitle action={<Badge tone="info"><Sparkles size={12} /> Evidence Log</Badge>}>전체 이력 ({activities.length})</SectionTitle>
          <ActivityFeed items={activities} byDate />
        </Card>
      )}

      <ReviewDocModal req={reviewReq} open={!!reviewReq} onClose={() => setReviewReq(null)} />
      <UserModal open={newAccount} presetCompanyId={c.id} onClose={() => setNewAccount(false)} />
      <Confirm
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        onConfirm={() => { archive(c.id, true, me); toast(`${c.name}을(를) 보관했습니다. 목록에서 빠지지만 기록은 그대로 남습니다.`); setConfirmArchive(false); }}
        title={`${c.name}을(를) 보관할까요?`}
        desc="삭제가 아니라 보관입니다. 기업고객 목록에서 빠지고 진행 중 프로젝트도 함께 보관되지만, 상담·자료·계약·활동 기록은 전부 남고 언제든 되돌릴 수 있습니다."
        confirmText="보관"
      />
      <CompanyModal open={editCompany} companyId={c.id} onClose={() => setEditCompany(false)} />
      <ProjectModal open={newProject} companyId={c.id} onClose={() => setNewProject(false)} onCreated={(id) => router.push(`/ax/projects/${id}`)} />
      <NewDocRequestModal projectId={newDoc} open={!!newDoc} onClose={() => setNewDoc(null)} />
      <NewConsultationModal open={newConsult} onClose={() => setNewConsult(false)} companyId={c.id} />
      <NewScheduleModal open={newSchedule} onClose={() => setNewSchedule(false)} companyId={c.id} projectId={active[0]?.id} />
      <PolicyDocsModal company={c} open={policyDocs} onClose={() => setPolicyDocs(false)} />
      <ProgressReportModal company={c} open={report && may("notice.write")} onClose={() => setReport(false)} />
      <RenewalModal company={c} contractId={renew ?? undefined} open={renew !== undefined && may("notice.write")} onClose={() => setRenew(undefined)} />
      <Suspense fallback={null}><FromUrl onTab={setTab} onReport={openReport} onRenew={openRenew} /></Suspense>
      <CompanyDocRequestModal companyId={c.id} open={companyDoc} onClose={() => setCompanyDoc(false)} />
      <LogContactModal company={c} open={logContact} onClose={() => setLogContact(false)} />
      <NewTaskModal open={newTask} onClose={() => setNewTask(false)} companyId={c.id} projectId={active[0]?.id} />
    </div>
  );
}

/** 고객에게 보이지 않는 탭임을 늘 같은 자리에서 알린다 */
function InternalOnly() {
  return (
    <div className="mb-3 flex items-center gap-2 rounded-xl bg-surface-2 px-4 py-2.5 text-[0.82rem] text-ink-2">
      <Lock size={14} className="shrink-0 text-ink-3" /> 내부용입니다 — 고객 화면에는 보이지 않습니다.
    </div>
  );
}

/** 일정 한 번 눌러 고객 화면에 올리기 / 내리기 */
function PortalVisibleToggle({ s }: { s: Schedule }) {
  const update = useStore((x) => x.updateSchedule);
  const toast = useStore((x) => x.toast);
  const me = useStore((x) => x.session?.userId) ?? "";
  if (!s.companyId) return null;
  const on = s.visibleToClient;
  return (
    <button
      type="button"
      data-portal-toggle={s.title}
      aria-pressed={on}
      onClick={() => { update(s.id, { visibleToClient: !on }, me); toast(on ? "고객 화면에서 내렸습니다." : "고객 화면 일정에 올렸습니다. 고객에게 알림이 갑니다."); }}
      className={cx("pressable inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[0.8rem] font-semibold", on ? "border-success bg-success-bg text-success" : "border-line-2 text-ink-2 hover:border-accent hover:text-accent")}
    >
      {on ? <><Eye size={14} /> 고객 화면에 보임</> : <><EyeOff size={14} /> 고객에게 보이기</>}
    </button>
  );
}

function SummaryBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <div className="mb-1 font-bold text-ink">{title}</div>
      {items.length ? <ul className="list-disc space-y-0.5 pl-5 text-ink-2">{items.map((i) => <li key={i}>{i}</li>)}</ul> : <div className="text-ink-3">-</div>}
    </div>
  );
}

export { Stat };

/**
 * 주소의 ?tab= · ?report=1 을 화면에 반영한다. 앱 안에서 링크로 넘어오면 주소창이 그리기보다 늦게 바뀌어
 * 처음 그릴 때 window.location 으로는 못 읽는다 — 그래서 주소가 바뀔 때마다 여기서 다시 맞춘다.
 *  ?tab=vault  현황표 · 지원사업 매칭 '서류 묶음' 등에서
 *  ?report=1   업무함의 '경과 보고' 업무에서 — 보고 창을 한 번만 연다
 *  ?renew=ct_x  업무함의 '갱신 협의' 업무에서 — 그 계약의 갱신 준비 창을 한 번만 연다
 */
function FromUrl({ onTab, onReport, onRenew }: { onTab: (t: TabKey) => void; onReport: () => void; onRenew: (contractId: string) => void }) {
  const sp = useSearchParams();
  const tab = sp.get("tab");
  const report = sp.get("report") === "1";
  const renew = sp.get("renew");
  const opened = useRef(false);
  const renewed = useRef(false);
  useEffect(() => { if (tab && TAB_KEYS.includes(tab as TabKey)) onTab(tab as TabKey); }, [tab, onTab]);
  useEffect(() => { if (report && !opened.current) { opened.current = true; onReport(); } }, [report, onReport]);
  useEffect(() => { if (renew && !renewed.current) { renewed.current = true; onRenew(renew); } }, [renew, onRenew]);
  return null;
}

function QuickAction({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="pressable flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-[0.88rem] font-semibold text-ink-2 hover:border-accent hover:text-ink">
      <span className="text-accent">{icon}</span>{label}
    </button>
  );
}

/** 업무 제목 앞의 기업 이름을 뗀다 — 기업 상세 안에서는 같은 이름이 반복될 뿐이다 */
function stripCompany(title: string, name: string) {
  for (const n of [name, shortCompanyName(name)]) if (n && title.startsWith(n)) return title.slice(n.length).trimStart() || title;
  return title;
}
