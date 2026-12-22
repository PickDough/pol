// Stage 2: LLM persona agents answer the item bank via `claude -p` (cheap model).
// Resumable: each (persona, chunk) result is cached in data/agents/raw/.
//
//   node src/agents/run-agents.ts [--limit N] [--concurrency 8] [--model haiku] [--chunk 95]
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rng } from "../core/linalg.ts";
import type { Model } from "../core/model.ts";
import { buildPersonas, type Persona } from "./personas.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const RAW = path.join(ROOT, "data/agents/raw");
const argv = process.argv.slice(2);
const opt = (n: string, d: string) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : d;
};
const LIMIT = Number(opt("limit", "100000"));
const CONC = Number(opt("concurrency", "8"));
const LLM = opt("model", "haiku");
const CHUNK = Number(opt("chunk", "48"));

const model: Model = JSON.parse(fs.readFileSync(path.join(ROOT, "models/v0-prior.json"), "utf8"));
const items = model.items;
const personas = buildPersonas().slice(0, LIMIT);
fs.mkdirSync(RAW, { recursive: true });

const SYSTEM =
  "You are taking part in a social-science simulation. You will role-play a specific person and answer a political " +
  "questionnaire exactly as that person would honestly answer it — not as an AI assistant, and without hedging toward " +
  "neutral answers unless that person would. Output only the requested JSON, nothing else.";

function chunksFor(p: Persona): string[][] {
  // Shuffle item order per persona to avoid order effects, then split into chunks.
  const r = rng([...p.id].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7));
  const ids = items.map((it) => it.id).sort(() => r() - 0.5);
  const out: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK) out.push(ids.slice(i, i + CHUNK));
  return out;
}

function prompt(p: Persona, ids: string[]): string {
  const byId = new Map(items.map((it) => [it.id, it]));
  const lines = ids.map((id, i) => `${i + 1}. ${byId.get(id)!.text}`);
  return (
    `${p.description}\n\nRate each statement from your perspective:\n` +
    `1 = strongly disagree, 2 = disagree, 3 = neutral/unsure, 4 = agree, 5 = strongly agree.\n\n` +
    `${lines.join("\n")}\n\n` +
    `Reply with ONLY a JSON object mapping every statement number to your rating, e.g. {"1": 4, "2": 1, ...}, covering all ${ids.length} statements.`
  );
}

function callClaude(input: string): Promise<{ text: string; cost: number }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "claude",
      ["-p", "--model", LLM, "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--no-session-persistence", "--output-format", "json", "--system-prompt", SYSTEM],
      { cwd: os.tmpdir(), stdio: ["pipe", "pipe", "pipe"] },
    );
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`claude exited ${code}: ${err.slice(0, 300)}`));
      try {
        const j = JSON.parse(out);
        resolve({ text: String(j.result ?? ""), cost: Number(j.total_cost_usd ?? 0) });
      } catch {
        reject(new Error(`bad CLI output: ${out.slice(0, 300)}`));
      }
    });
    child.stdin.end(input);
  });
}

function parseAnswers(text: string, n: number): number[] | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(m[0]);
  } catch {
    return null;
  }
  const out: number[] = [];
  for (let i = 1; i <= n; i++) {
    const v = Number(obj[String(i)]);
    if (!Number.isInteger(v) || v < 1 || v > 5) return null;
    out.push(v);
  }
  return out;
}

interface Job {
  persona: Persona;
  chunk: number;
  ids: string[];
  file: string;
}
const jobs: Job[] = [];
for (const p of personas)
  chunksFor(p).forEach((ids, chunk) => {
    const file = path.join(RAW, `${p.id}-${chunk}.json`);
    if (!fs.existsSync(file)) jobs.push({ persona: p, chunk, ids, file });
  });

let done = 0;
let failed = 0;
let cost = 0;
const t0 = Date.now();
console.log(`${personas.length} personas, ${jobs.length} calls to run (model ${LLM}, concurrency ${CONC})`);

async function worker() {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    let ok = false;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      try {
        const res = await callClaude(prompt(job.persona, job.ids));
        cost += res.cost;
        const ans = parseAnswers(res.text, job.ids.length);
        if (!ans) {
          if (attempt === 2) console.error(`  ${job.persona.id}-${job.chunk}: unparseable: ${res.text.slice(0, 200)}`);
          continue;
        }
        fs.writeFileSync(job.file, JSON.stringify({ persona: job.persona, ids: job.ids, answers: ans, llm: LLM, cost: res.cost }));
        ok = true;
      } catch (e) {
        if (attempt === 2) console.error(`  ${job.persona.id}-${job.chunk}: ${(e as Error).message}`);
      }
    }
    ok ? done++ : failed++;
    if ((done + failed) % 20 === 0)
      console.log(`  ${done + failed} calls · ${failed} failed · $${cost.toFixed(3)} · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
}
await Promise.all(Array.from({ length: CONC }, worker));
console.log(`finished: ${done} ok, ${failed} failed, cost $${cost.toFixed(3)}, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
