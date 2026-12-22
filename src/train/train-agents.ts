// Stage 2 training: fit the model on LLM persona answers, drop bad items, validate on held-out agents.
//
//   node src/train/train-agents.ts [--drop-r 0.15] [--holdout 0.2]
// Outputs: models/v1-agents.json, models/latest.json, data/reports/agents.md
import fs from "node:fs";
import path from "node:path";
import { AXES, D } from "../core/axes.ts";
import type { Model } from "../core/model.ts";
import { evalReplay, formatRows } from "../sim/cat-eval.ts";
import { type Dataset, DEFAULT_FIT, fit, itemDiagnostics, pearson, personThetas } from "./fit.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const argv = process.argv.slice(2);
const opt = (n: string, d: number) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? Number(argv[i + 1]) : d;
};
const DROP_R = opt("drop-r", 0.15);
const HOLDOUT = opt("holdout", 0.2);
const log = (s = "") => {
  console.log(s);
  report.push(s);
};
const report: string[] = [];

const prior: Model = JSON.parse(fs.readFileSync(path.join(ROOT, "models/v0-prior.json"), "utf8"));
const idx = new Map(prior.items.map((it, i) => [it.id, i]));

// ---- assemble dataset ----
const RAW = path.join(ROOT, "data/agents/raw");
const rows = new Map<string, { persona: any; answers: (number | null)[] }>();
for (const f of fs.readdirSync(RAW)) {
  const j = JSON.parse(fs.readFileSync(path.join(RAW, f), "utf8"));
  const row = rows.get(j.persona.id) ?? { persona: j.persona, answers: prior.items.map(() => null) };
  j.ids.forEach((id: string, k: number) => {
    if (idx.has(id)) row.answers[idx.get(id)!] = j.answers[k] - 1;
  });
  rows.set(j.persona.id, row);
}
const all = [...rows.values()].filter((r) => r.answers.filter((x) => x !== null).length >= prior.items.length * 0.8);
const hash = (s: string) => [...s].reduce((h, ch) => (h * 33 + ch.charCodeAt(0)) >>> 0, 5381);
const isTest = (id: string) => (hash(id) % 1000) / 1000 < HOLDOUT;
const train = all.filter((r) => !isTest(r.persona.id));
const test = all.filter((r) => isTest(r.persona.id));
log(`# Stage 2: LLM-agent training report`);
log(`\n${new Date().toISOString()} · ${all.length} complete personas (${train.length} train / ${test.length} held out) · ${prior.items.length} items`);

const ds = (rs: typeof all): Dataset => ({ responses: rs.map((r) => r.answers), labels: rs.map((r) => r.persona.id) });

// ---- answer-style sanity ----
const dist = [0, 0, 0, 0, 0];
for (const r of all) for (const x of r.answers) if (x !== null) dist[x]++;
const tot = dist.reduce((s, v) => s + v, 0);
log(`\nAnswer distribution (1..5): ${dist.map((v) => ((100 * v) / tot).toFixed(1) + "%").join("  ")}`);

// ---- pass 1: fit all items ----
log(`\n## Pass 1: fit all items`);
const fit1 = fit(prior.items, ds(train), { ...DEFAULT_FIT, log: (m) => console.log("  " + m) });
const diag1 = itemDiagnostics(fit1.items, ds(train), fit1.thetas);
const bad = diag1.filter((d) => !(d.r >= DROP_R));
log(`Items failing (item-axis r < ${DROP_R}): ${bad.length}`);
for (const b of bad.sort((x, y) => x.r - y.r)) {
  const it = prior.items[idx.get(b.id)!];
  log(`- ${b.id} [${AXES[b.axis].key}] r=${b.r.toFixed(2)} · ${it.text} (${it.sourceRef})`);
}

// ---- pass 2: refit without bad items ----
const keep = prior.items.filter((it) => !bad.some((b) => b.id === it.id));
const keepIdx = keep.map((it) => idx.get(it.id)!);
const sub = (rs: typeof all): Dataset => ({ responses: rs.map((r) => keepIdx.map((i) => r.answers[i])) });
log(`\n## Pass 2: refit on ${keep.length} items`);
const fit2 = fit(keep, sub(train), { ...DEFAULT_FIT, log: (m) => console.log("  " + m) });
const diag2 = itemDiagnostics(fit2.items, sub(train), fit2.thetas);

// weight changes vs prior
const changes = fit2.items
  .map((it) => {
    const ax = diag2.find((d) => d.id === it.id)!.axis;
    return { it, ax, prior: it.load[ax], now: it.a[ax], cross: diag2.find((d) => d.id === it.id)!.crossMax };
  })
  .sort((a, b) => Math.abs(b.now) - Math.abs(a.now));
log(`\nStrongest items after training (|weight| on primary axis):`);
for (const c of changes.slice(0, 10)) log(`- ${c.now.toFixed(2)} [${AXES[c.ax].key}] ${c.it.text}`);
log(`\nWeakest kept items:`);
for (const c of changes.slice(-8)) log(`- ${c.now.toFixed(2)} [${AXES[c.ax].key}] ${c.it.text}`);
const crossers = changes.filter((c) => c.cross > 0.3).sort((a, b) => b.cross - a.cross);
log(`\nItems that learned a cross-loading > 0.3: ${crossers.length}`);
for (const c of crossers.slice(0, 10)) {
  const k = c.it.a.map((a, i) => (c.it.load[i] === 0 ? Math.abs(a) : 0)).reduce((bi, v, i, arr) => (v > arr[bi] ? i : bi), 0);
  log(`- [${AXES[c.ax].key}→${AXES[k].key} ${c.it.a[k].toFixed(2)}] ${c.it.text}`);
}

// ---- axis correlations in the agent population ----
log(`\n## Axis correlations among agents`);
const th = fit2.thetas;
const corrM = AXES.map((_, a) => AXES.map((_, b) => pearson(th.map((t) => t[a]), th.map((t) => t[b]))));
log("```\n" + "          " + AXES.map((a) => a.key.slice(0, 6).padStart(7)).join("") + "\n" +
  corrM.map((row, a) => AXES[a].key.padEnd(10) + row.map((v) => v.toFixed(2).padStart(7)).join("")).join("\n") + "\n```");

// ---- reference profiles (archetype centroids, using all data) ----
const model: Model = {
  version: `v1-agents-${new Date().toISOString().slice(0, 10)}`,
  createdAt: new Date().toISOString(),
  notes: `Trained on ${train.length} LLM persona agents (claude haiku). ${bad.length} items dropped (r<${DROP_R}). Joint-MAP GPCM. Not calibrated on humans.`,
  items: fit2.items,
};
const allThetas = personThetas(fit2.items, sub(all));
const groups = new Map<string, number[][]>();
all.forEach((r, n) => {
  if (r.persona.kind !== "archetype") return;
  const g = groups.get(r.persona.archetype) ?? [];
  g.push(allThetas[n]);
  groups.set(r.persona.archetype, g);
});
model.ideologies = [...groups].map(([name, ts]) => ({
  name,
  theta: Array.from({ length: D }, (_, k) => +(ts.reduce((s, t) => s + t[k], 0) / ts.length).toFixed(3)),
}));
log(`\n## Reference profiles (archetype means, θ in population SD)`);
log("```\n" + "".padEnd(30) + AXES.map((a) => a.key.slice(0, 6).padStart(7)).join(""));
for (const id of model.ideologies) log(id.name.padEnd(30) + id.theta.map((v) => v.toFixed(2).padStart(7)).join(""));
log("```");

// ---- held-out validation: replay real agent answers through the adaptive test ----
log(`\n## Held-out validation (${test.length} agents never seen in training)`);
log(`Truth = position from all ${keep.length} answers. Adaptive runs replay the agent's actual answers.`);
const testRows = sub(test).responses;
const truth = personThetas(fit2.items, sub(test));
const evalRows = (["fast", "medium", "deep"] as const).map((m) => evalReplay(model, testRows, truth, m));
// prior model, same replay, same truth (for comparison)
const priorKeep: Model = { ...prior, items: keep };
const priorRows = (["fast", "medium", "deep"] as const).map((m) => {
  const r = evalReplay(priorKeep, testRows, truth, m);
  r.label = `prior ${m}`;
  return r;
});
log("```\n" + formatRows([...priorRows, ...evalRows], AXES.map((a) => a.key.slice(0, 4))) + "\n```");

fs.writeFileSync(path.join(ROOT, `models/${model.version}.json`), JSON.stringify(model, null, 1));
fs.writeFileSync(path.join(ROOT, "models/latest.json"), JSON.stringify(model, null, 1));
fs.mkdirSync(path.join(ROOT, "data/reports"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "data/reports/agents.md"), report.join("\n") + "\n");
console.log(`\nSaved models/${model.version}.json (+ models/latest.json) and data/reports/agents.md`);
