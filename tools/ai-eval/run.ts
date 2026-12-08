// AI 상담 정리 평가 — 가상 메모 세트(dev · holdout)로 항목별 정밀도 · 재현율, 다음 할 일 · 기한 정확도를 잰다.
//   npx tsx tools/ai-eval/run.ts                 두 세트 점수
//   npx tsx tools/ai-eval/run.ts --detail=dev    dev 세트의 틀린 항목까지 (규칙을 고칠 때는 dev 만 본다)
//   npx tsx tools/ai-eval/run.ts --save=라벨      결과를 tools/ai-eval/results/날짜-라벨.json 으로 저장
// 가상 메모로 잰 값이며 실제 상담 메모 성능(실증)이 아니다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { consultDigest } from "../../src/lib/ai-engines";

type Cat = "promises" | "documents" | "requirements" | "checks";
export const CATS: Cat[] = ["promises", "documents", "requirements", "checks"];
interface Gold { promises: string[]; documents: string[]; requirements: string[]; checks: string[]; next: string | null; due: string | null }
interface Memo { id: string; style: string; notes: string; gold: Gold }
interface MemoSet { base: string; memos: Memo[] }
export interface Score {
  set: string; memos: number;
  cats: Record<Cat, { tp: number; fp: number; fn: number; items: number; precision: number; recall: number; f1: number }>;
  next: { ok: number; total: number; spurious: number };
  due: { ok: number; total: number };
  misses: string[];
}

const norm = (s: string) => s.replace(/\s+/g, "");
const pct = (a: number, b: number) => (b === 0 ? 1 : a / b);
const DIR = new URL(".", import.meta.url);

export type SetName = "dev" | "holdout" | "real";
export function loadSet(name: SetName): MemoSet {
  return JSON.parse(readFileSync(new URL(`consult-memos.${name}.json`, DIR), "utf8"));
}

export function evaluate(name: SetName): Score {
  const set = loadSet(name);
  const base = new Date(set.base);
  // tp · fn: 정답 말 기준(찾았나) / items · fp: 엔진이 낸 항목 기준(맞는 말이 들어 있나)
  const acc = Object.fromEntries(CATS.map((c) => [c, { tp: 0, fp: 0, fn: 0, items: 0 }])) as Record<Cat, { tp: number; fp: number; fn: number; items: number }>;
  let nextOk = 0, nextTotal = 0, spurious = 0, dueOk = 0;
  const misses: string[] = [];
  for (const m of set.memos) {
    const d = consultDigest(m.notes, { base }) as ReturnType<typeof consultDigest> & { due?: string; found?: { checks: string[] } };
    const got: Record<Cat, string[]> = {
      promises: d.summary.promises,
      documents: d.summary.documents,
      requirements: d.summary.requirements,
      // 엔진이 덧붙이는 안내 문장('…찾지 못했습니다')은 메모에서 찾은 것이 아니므로 뺀다
      checks: d.found?.checks ?? d.checks.filter((c) => !c.includes("찾지 못했습니다")),
    };
    for (const c of CATS) {
      const golds = m.gold[c];
      for (const g of golds) {
        if (got[c].some((x) => norm(x).includes(norm(g)))) acc[c].tp++;
        else { acc[c].fn++; misses.push(`${m.id} ${c} 놓침: "${g}"`); }
      }
      for (const x of got[c]) {
        acc[c].items++;
        if (!golds.some((g) => norm(x).includes(norm(g)))) { acc[c].fp++; misses.push(`${m.id} ${c} 잘못 넣음: "${x}"`); }
      }
    }
    if (m.gold.next) {
      nextTotal++;
      if (norm(d.summary.nextAction).includes(norm(m.gold.next))) nextOk++;
      else misses.push(`${m.id} 다음 할 일: "${d.summary.nextAction}" (정답에 "${m.gold.next}")`);
    } else if (d.summary.nextAction) spurious++;
    const due = d.due ?? null;
    if (due === m.gold.due) dueOk++;
    else misses.push(`${m.id} 기한: ${due ?? "없음"} (정답 ${m.gold.due ?? "없음"})`);
  }
  const cats = Object.fromEntries(CATS.map((c) => {
    const { tp, fp, fn, items } = acc[c];
    const precision = pct(items - fp, items);
    const recall = pct(tp, tp + fn);
    return [c, { tp, fp, fn, items, precision, recall, f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0 }];
  })) as Score["cats"];
  return { set: name, memos: set.memos.length, cats, next: { ok: nextOk, total: nextTotal, spurious }, due: { ok: dueOk, total: set.memos.length }, misses };
}

const LABEL: Record<Cat, string> = { promises: "약속", documents: "필요 자료", requirements: "요구사항", checks: "확인 필요" };
export function table(s: Score): string {
  const p = (x: number) => `${Math.round(x * 100)}%`.padStart(5);
  const rows = CATS.map((c) => `  ${LABEL[c].padEnd(6)} 정밀도 ${p(s.cats[c].precision)} · 재현율 ${p(s.cats[c].recall)}  (맞음 ${s.cats[c].tp} · 잘못 넣음 ${s.cats[c].fp} · 놓침 ${s.cats[c].fn})`);
  return [`[${s.set}] 메모 ${s.memos}건`, ...rows,
    `  다음 할 일 ${s.next.ok}/${s.next.total} (정답 없는데 만든 것 ${s.next.spurious})`,
    `  기한 날짜  ${s.due.ok}/${s.due.total}`].join("\n");
}

if (process.argv[1] && process.argv[1].endsWith("run.ts")) {
  const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
  const detail = arg("detail");
  const out: Score[] = [];
  // real = 실제 메모(이름 · 연락처 · 금액을 지운 것) — 저장소에 넣지 않는다(.gitignore). 파일이 있을 때만 잰다
  const sets: SetName[] = existsSync(new URL("consult-memos.real.json", DIR)) ? ["dev", "holdout", "real"] : ["dev", "holdout"];
  for (const name of sets) {
    const s = evaluate(name);
    out.push(s);
    console.log(table(s));
    if (detail === name) console.log(s.misses.map((x) => "    · " + x).join("\n"));
  }
  const label = arg("save");
  if (label) {
    mkdirSync(new URL("results/", DIR), { recursive: true });
    const day = new Date().toISOString().slice(0, 10);
    writeFileSync(new URL(`results/${day}-${label}.json`, DIR), JSON.stringify(out.map(({ misses, ...rest }) => ({ ...rest, misses: misses.length })), null, 2) + "\n");
    console.log(`저장: tools/ai-eval/results/${day}-${label}.json`);
  }
}
