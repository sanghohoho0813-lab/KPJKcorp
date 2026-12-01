"use client";

import { type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, CircleHelp, Sparkles, X } from "lucide-react";
import { AI_MODE_LABEL, aiAction, type AiActionDef } from "@/lib/ai-actions";
import type { AiResult } from "@/lib/ai-engines";
import { cx } from "@/components/ui/ui";

/**
 * 실제로 작동하는 AI 버튼 — 보라색 + 반짝이 아이콘은 이 버튼에만 쓴다.
 * 설명만 여는 버튼(AI · 자동화 설명)은 회색이라 눈으로 구분된다.
 */
export function AiActionButton({ action, onClick, pressed, label, className }: { action: AiActionDef["id"]; onClick: () => void; pressed?: boolean; label?: string; className?: string }) {
  const def = aiAction(action);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      data-testid={`ai-btn-${action}`}
      title={`${def.name} — ${AI_MODE_LABEL[def.mode]}`}
      className={cx(
        "ai-btn pressable inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[0.8rem] font-bold transition-colors",
        pressed
          ? "border-[color:var(--nav-ai-ink)] bg-[color:var(--nav-ai-ink)] text-white"
          : "border-[color:var(--nav-ai-ink)]/35 bg-[color:var(--nav-ai)]/15 text-[color:var(--nav-ai-ink)] hover:bg-[color:var(--nav-ai)]/25",
        className,
      )}
    >
      <Sparkles size={14} />
      {label ?? def.name}
    </button>
  );
}

/**
 * AI 결과 창 — 모든 AI 버튼이 같은 모양으로 보여 준다.
 * 방식 표시(규칙 기반 · 외부 AI 미연결) → 한 줄 결론 → 근거 → 내용 → 확인 필요 → 사람이 누르는 버튼.
 * 저장 · 발송은 children/actions 의 버튼을 사람이 눌러야만 일어난다.
 */
export function AiResultPanel({ action, result, onClose, actions, footnote, children, className }: { action: AiActionDef["id"]; result: AiResult; onClose: () => void; actions?: ReactNode; footnote?: string; children?: ReactNode; className?: string }) {
  const def = aiAction(action);
  return (
    <section
      data-testid={`ai-result-${action}`}
      aria-label={`${def.name} 결과`}
      className={cx("rounded-xl border border-[color:var(--nav-ai-ink)]/30 bg-[color:var(--nav-ai)]/[0.07] px-4 py-3 text-[0.88rem]", className)}
    >
      <div className="flex items-start gap-2">
        <Sparkles size={16} className="mt-0.5 shrink-0 text-[color:var(--nav-ai-ink)]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold text-ink">{def.name}</span>
            <span data-testid="ai-mode" className="rounded-md border border-[color:var(--nav-ai-ink)]/30 bg-surface px-1.5 py-0.5 text-[0.68rem] font-bold text-[color:var(--nav-ai-ink)]">{AI_MODE_LABEL[def.mode]}</span>
          </div>
          <div className="mt-1 font-semibold text-ink" data-testid="ai-headline">{result.headline}</div>
        </div>
        <button type="button" onClick={onClose} aria-label="AI 결과 닫기" className="pressable icon-btn -mr-1 -mt-1 shrink-0 text-ink-3 hover:bg-surface-2 hover:text-ink"><X size={16} /></button>
      </div>

      {result.insufficient ? (
        <div data-testid="ai-insufficient" className="mt-2 flex items-start gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-ink-2">
          <CircleHelp size={15} className="mt-0.5 shrink-0 text-ink-3" />
          <span>{result.insufficient}</span>
        </div>
      ) : (
        <>
          {result.reasons.length > 0 && (
            <div className="mt-2">
              <div className="text-[0.75rem] font-bold text-ink-3">근거</div>
              <ul className="mt-0.5 space-y-0.5 text-[0.8rem] text-ink-2">
                {result.reasons.map((r) => <li key={r}>· {r}</li>)}
              </ul>
            </div>
          )}
          {result.sections.length > 0 && (
            <div className="mt-2.5 grid gap-2 md:grid-cols-2">
              {result.sections.map((s) => (
                <div key={s.title} className={cx("rounded-lg border bg-surface px-3 py-2", s.tone === "warn" ? "border-error/35" : s.tone === "ok" ? "border-success/35" : "border-line")}>
                  <div className="mb-1 flex items-center gap-1.5 text-[0.8rem] font-bold">
                    {s.tone === "warn" ? <AlertTriangle size={13} className="text-error" /> : s.tone === "ok" ? <CheckCircle2 size={13} className="text-success" /> : null}
                    {s.title} <span className="font-semibold text-ink-3">{s.items.length}</span>
                  </div>
                  <ul className="space-y-0.5 text-[0.84rem] text-ink-2">
                    {s.items.map((x, i) => <li key={`${x}-${i}`} className="break-words">· {x}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {result.checks.length > 0 && (
            <div data-testid="ai-checks" className="mt-2.5 rounded-lg border border-warning/35 bg-warning-bg/50 px-3 py-2">
              <div className="mb-0.5 flex items-center gap-1.5 text-[0.78rem] font-bold text-warning"><AlertTriangle size={13} /> 확인 필요</div>
              <ul className="space-y-0.5 text-[0.82rem] text-ink-2">
                {result.checks.map((c) => <li key={c}>· {c}</li>)}
              </ul>
            </div>
          )}
          {children}
        </>
      )}

      {footnote && !result.insufficient && <p className="mt-2 text-[0.74rem] text-ink-3">{footnote}</p>}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className="mr-auto text-[0.74rem] text-ink-3">{def.human}</span>
        {!result.insufficient && actions}
      </div>
    </section>
  );
}

/** 작동 중인 AI 기능 옆의 방식 표시 — "AI READY"(설명) 대신 지금 실제로 어떻게 계산되는지를 적는다 */
export function AiModeChip({ action, className }: { action: AiActionDef["id"]; className?: string }) {
  const def = aiAction(action);
  return (
    <span data-testid="ai-mode" title={`${def.name}: ${def.output}`} className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[color:var(--nav-ai-ink)]/30 bg-[color:var(--nav-ai)]/10 px-1.5 py-0.5 text-[0.7rem] font-bold text-[color:var(--nav-ai-ink)]", className)}>
      <Sparkles size={11} /> {AI_MODE_LABEL[def.mode]}
    </span>
  );
}
