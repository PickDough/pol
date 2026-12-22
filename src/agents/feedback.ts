// Result feedback: replay cached persona answers through the adaptive web test, render the full result page
// as text (type, variant, description, beliefs, thinkers + quotes, all axes), and ask the same persona how
// well it describes them. Uses held-out personas first (not used for training) where possible.
//
//   node src/agents/feedback.ts [--n 24] [--mode medium] [--model haiku] [--concurrency 6]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { buildPersonas, type Persona } from "./personas.ts";
// The web app's own logic, so the feedback is about exactly what users see.
import { Session, scoreAxes } from "../../site/core/engine.js";
import { AXES } from "../../site/core/axes.js";
import { phi } from "../../site/core/linalg.js";
import { definingTraits, intensity, rankTypes, typeCentroids, variantAxes } from "../../site/types.js";

const ROOT = path.resolve(import.meta.dirname, "../..");
const RAW = path.join(ROOT, "data/agents/raw");
const OUT_RAW = path.join(RAW, "feedback");
const argv = process.argv.slice(2);
const opt = (k: string, d: string) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : d;
};
const N = Number(opt("n", "24"));
const MODE = opt("mode", "medium");
const LLM = opt("model", "haiku");
const CONC = Number(opt("concurrency", "6"));

const read = (p: string) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const model = read("site/model.json");
const TYPES = read("site/i18n/types.json");
const FIG = read("site/i18n/figures.json");
const UI = read("site/i18n/ui.json").en;
const CENTROIDS = typeCentroids(model, TYPES);
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k]));

// ---- persona selection: held-out first, one per archetype, half archetypes / half ordinary ----
const hash = (s: string) => [...s].reduce((h, ch) => (h * 33 + ch.charCodeAt(0)) >>> 0, 5381);
const isTest = (id: string) => (hash(id) % 1000) / 1000 < 0.2;
const answersFor = new Map<string, Map<string, number>>();
for (const f of fs.readdirSync(RAW)) {
  if (!f.endsWith(".json")) continue;
  const j = JSON.parse(fs.readFileSync(path.join(RAW, f), "utf8"));
  const m = answersFor.get(j.persona.id) ?? new Map();
  j.ids.forEach((id: string, k: number) => m.set(id, j.answers[k] - 1));
  answersFor.set(j.persona.id, m);
}
const all = buildPersonas().filter((p) => (answersFor.get(p.id)?.size ?? 0) > 250);
const order = [...all].sort((a, b) => Number(isTest(b.id)) - Number(isTest(a.id)) || hash(a.id) - hash(b.id));
const picked: Persona[] = [];
const seenArch = new Set<string>();
for (const kind of ["archetype", "ordinary"] as const)
  for (const p of order) {
    if (picked.filter((x) => x.kind === kind).length >= N / 2) break;
    if (p.kind !== kind || (p.archetype && seenArch.has(p.archetype))) continue;
    if (p.archetype) seenArch.add(p.archetype);
    picked.push(p);
  }

// ---- run the test and render the result page as text ----
function lean(i: number, theta: number) {
  const ax = UI.axes[AXES[i].key];
  const pct = 100 * phi(theta);
  return Math.abs(pct - 50) < 5 ? UI.centre : fmt(UI.leanTo, { pole: pct >= 50 ? ax.pos : ax.neg, pct: Math.round(pct >= 50 ? pct : 100 - pct) });
}

function runTest(p: Persona) {
  const ans = answersFor.get(p.id)!;
  const s = new Session(model, MODE, { seed: hash(p.id) });
  for (let it = s.next(); it; it = s.next()) s.answer(it, ans.has(it.id) ? ans.get(it.id)! : null);
  const post = s.post;
  const ranked = rankTypes(post.theta, CENTROIDS);
  const top = ranked[0];
  const tt = TYPES.en[top.id];
  const traits = definingTraits(post.theta).map((x: any) => {
    const ax = UI.axes[AXES[x.axis].key];
    const pole = x.theta > 0 ? ax.pos : ax.neg;
    return Math.abs(x.theta) > 1.2 ? fmt(UI.strongly, { pole }) : pole;
  });
  const variant = variantAxes(top).map((v: any) => {
    const ax = UI.axes[AXES[v.axis].key];
    return fmt(UI.variantItem, { pole: v.delta > 0 ? ax.pos : ax.neg });
  });
  const axes = scoreAxes(post).map((r: any, i: number) => {
    const ax = UI.axes[AXES[i].key];
    const toPos = r.pct >= 50;
    const [lo, hi] = toPos ? [r.lo, r.hi] : [100 - r.hi, 100 - r.lo];
    return `- ${ax.name} (${ax.neg} ↔ ${ax.pos}): ${lean(i, post.theta[i])}  [90% range ${Math.round(lo)}–${Math.round(hi)}% ${toPos ? ax.pos : ax.neg}]`;
  });
  const thinkers = top.figures.map((id: string) => {
    const f = FIG[id];
    return `"${f.quote.en}"\n  — ${f.name.en} (${f.years}), ${f.source.en}`;
  });
  const text = [
    `YOUR POLITICAL TYPE: ${tt.name}`,
    `"${tt.tagline}"`,
    ``,
    `Match: ${top.match}%`,
    `Profile: ${UI.intensity[intensity(post.theta)]}`,
    `Traits: ${traits.join(" · ") || "—"}`,
    `Variant: ${variant.join(" · ") || UI.variantNone}`,
    `Mode: ${MODE}, ${s.answeredCount} questions answered`,
    ``,
    `ABOUT THIS TYPE`,
    tt.desc,
    `Core beliefs:`,
    ...tt.beliefs.map((b: string) => `- ${b}`),
    `Open tension: ${tt.tension}`,
    ``,
    `KINDRED THINKERS`,
    ...thinkers,
    ``,
    `ALL 8 AXES (percent = where you sit relative to the population, 50% = centre)`,
    ...axes,
    ``,
    `ALSO CLOSE`,
    ...ranked.slice(1, 4).map((r: any) => `- ${r.match}% ${TYPES.en[r.id].name}: ${TYPES.en[r.id].tagline}`),
  ].join("\n");
  return { text, type: top.id, match: top.match, variant, n: s.answeredCount, theta: post.theta };
}

// ---- ask the persona ----
const SYSTEM =
  "You are taking part in a social-science simulation. You role-play a specific person who just took an online " +
  "political test and is reading their result. React exactly as that person honestly would — real people often " +
  "disagree with test results, feel mislabelled, or dislike the thinkers they are compared to. Do not be polite on " +
  "the test's behalf. Output only the requested JSON.";

function feedbackPrompt(p: Persona, result: string) {
  return (
    `${p.description}\n\nYou just finished an adaptive political test. This is your full result page:\n\n` +
    `----- RESULT -----\n${result}\n----- END -----\n\n` +
    `As this person, judge the result. Reply with ONLY this JSON object:\n` +
    `{\n` +
    `  "overall": 1-5,        // how accurately the whole result describes you\n` +
    `  "typeFit": 1-5,        // does the type name, tagline and description fit you\n` +
    `  "variantFit": 1-5,     // does the "Variant" line capture how you differ from that type (3 if it says typical and that is fine)\n` +
    `  "axesAccuracy": 1-5,   // are the 8 axis positions right\n` +
    `  "thinkersFit": 1-5,    // would you identify with these thinkers and quotes\n` +
    `  "wrongAxes": [],       // names of axes that are clearly wrong for you, e.g. ["Military"]\n` +
    `  "betterType": null,    // if another listed type or a label of your own fits better, name it, else null\n` +
    `  "bestPart": "",        // one sentence\n` +
    `  "worstPart": "",       // one sentence\n` +
    `  "wouldShare": true,    // would you share this result with friends\n` +
    `  "comment": ""          // 2-3 sentences, first person, in your own voice\n` +
    `}`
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

const parse = (text: string) => {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0].replace(/\/\/[^\n]*/g, ""));
  } catch {
    return null;
  }
};

fs.mkdirSync(OUT_RAW, { recursive: true });
const rows: any[] = [];
let cost = 0;
const queue = [...picked];
console.log(`${picked.length} personas (${picked.filter((p) => isTest(p.id)).length} held-out), mode ${MODE}, model ${LLM}`);
async function worker() {
  for (let p = queue.shift(); p; p = queue.shift()) {
    const r = runTest(p);
    const file = path.join(OUT_RAW, `${p.id}-${MODE}.json`);
    let fb: any = null;
    if (fs.existsSync(file)) {
      const cached = JSON.parse(fs.readFileSync(file, "utf8"));
      if (cached.result === r.text) fb = cached.feedback;
    }
    for (let attempt = 0; !fb && attempt < 3; attempt++) {
      try {
        const res = await callClaude(feedbackPrompt(p, r.text));
        cost += res.cost;
        fb = parse(res.text);
      } catch (e) {
        console.error(`${p.id}: ${(e as Error).message}`);
      }
    }
    if (fb) fs.writeFileSync(file, JSON.stringify({ persona: p, result: r.text, feedback: fb }, null, 1));
    rows.push({ p, r, fb });
    console.log(`${String(rows.length).padStart(2)}/${picked.length} ${p.id.padEnd(6)} ${(p.archetype ?? "ordinary").padEnd(32)} → ${r.type.padEnd(14)} ${String(r.match).padStart(3)}%  overall ${fb?.overall ?? "?"}`);
  }
}
await Promise.all(Array.from({ length: CONC }, worker));

// ---- report ----
const ok = rows.filter((x) => x.fb);
const mean = (k: string) => (ok.reduce((s, x) => s + Number(x.fb[k] ?? 0), 0) / ok.length).toFixed(2);
const wrong: Record<string, number> = {};
for (const x of ok) for (const a of x.fb.wrongAxes ?? []) wrong[a] = (wrong[a] ?? 0) + 1;
const date = new Date().toISOString().slice(0, 10);
const md = [
  `# Result feedback from persona agents (${date})`,
  ``,
  `${ok.length}/${rows.length} personas answered · mode ${MODE} · model ${LLM} · cost $${cost.toFixed(2)} · ` +
    `${rows.filter((x) => isTest(x.p.id)).length} held out from training`,
  ``,
  `Each persona's cached answers were replayed through the adaptive web test; the full result page (as text) was`,
  `then shown to the same persona, who rated it. Caveat: LLM personas are not people, and most of these personas`,
  `also shaped the type definitions, so this measures consistency more than truth.`,
  ``,
  `| metric | mean (1–5) |`,
  `|---|---|`,
  ...["overall", "typeFit", "variantFit", "axesAccuracy", "thinkersFit"].map((k) => `| ${k} | ${mean(k)} |`),
  `| would share | ${ok.filter((x) => x.fb.wouldShare).length}/${ok.length} |`,
  ``,
  `Axes flagged as wrong: ${Object.entries(wrong).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}`,
  ``,
  `| persona | type | match | variant | overall | type | variant | axes | thinkers | wrong axes | better type |`,
  `|---|---|---|---|---|---|---|---|---|---|---|`,
  ...rows.map(
    ({ p, r, fb }) =>
      `| ${p.id} ${p.archetype ?? "ordinary"}${isTest(p.id) ? " (held-out)" : ""} | ${TYPES.en[r.type].name} | ${r.match}% | ${r.variant.join(", ") || "—"} | ${fb?.overall ?? "?"} | ${fb?.typeFit ?? "?"} | ${fb?.variantFit ?? "?"} | ${fb?.axesAccuracy ?? "?"} | ${fb?.thinkersFit ?? "?"} | ${(fb?.wrongAxes ?? []).join(", ")} | ${fb?.betterType ?? ""} |`,
  ),
  ``,
  `## Comments`,
  ``,
  ...rows.flatMap(({ p, r, fb }) => [
    `**${p.id} · ${p.archetype ?? "ordinary"} → ${TYPES.en[r.type].name} (${r.match}%)**`,
    `> ${p.description}`,
    ``,
    `- best: ${fb?.bestPart ?? "?"}`,
    `- worst: ${fb?.worstPart ?? "?"}`,
    `- "${fb?.comment ?? "?"}"`,
    ``,
  ]),
].join("\n");
const outFile = path.join(ROOT, `data/reports/feedback-${MODE}-${date}.md`);
fs.writeFileSync(outFile, md);
console.log(`\ncost $${cost.toFixed(2)} → ${path.relative(ROOT, outFile)}`);
