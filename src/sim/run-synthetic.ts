// Stage 1: synthetic validation.
//  1. invent a true world (item params differ from author priors; ~3% items secretly reversed)
//  2. generate a training population, train from the author priors
//  3. check: are true weights recovered? are reversed items flagged?
//  4. run adaptive tests on fresh simulees: prior model vs trained model vs random baseline
// Usage: node src/sim/run-synthetic.ts [--train 1000] [--test 300]
import fs from "node:fs";
import path from "node:path";
import { AXES } from "../core/axes.ts";
import { rng } from "../core/linalg.ts";
import type { Model } from "../core/model.ts";
import { DEFAULT_FIT, fit, itemDiagnostics, pearson } from "../train/fit.ts";
import { evalAdaptive, evalFull, evalRandom, formatRows } from "./cat-eval.ts";
import { makeTrueWorld, samplePopulation, simulateAnswers } from "./synth.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const arg = (name: string, def: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : def;
};
const NTRAIN = arg("train", 1000);
const NTEST = arg("test", 300);

const prior: Model = JSON.parse(fs.readFileSync(path.join(ROOT, "models/v0-prior.json"), "utf8"));
const r = rng(42);
const world = makeTrueWorld(prior.items, r);
console.log(`true world: ${prior.items.length} items, ${world.flipped.size} secretly reversed`);

const trainThetas = samplePopulation(NTRAIN, r);
const train = simulateAnswers(world.items, trainThetas, r);
console.log(`training on ${NTRAIN} synthetic respondents x ${prior.items.length} items`);
const t0 = Date.now();
const res = fit(prior.items, train, { ...DEFAULT_FIT, log: (m) => console.log("  " + m) });
console.log(`trained in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

// weight recovery (authored loadings only)
const fa: number[] = [], ta: number[] = [], pa: number[] = [];
res.items.forEach((it, i) =>
  it.load.forEach((l, k) => {
    if (l !== 0 && !world.flipped.has(i)) {
      fa.push(it.a[k]);
      ta.push(world.items[i].a[k]);
      pa.push(l);
    }
  }),
);
console.log(`\nweight recovery  corr(trained, true) = ${pearson(fa, ta).toFixed(3)}   corr(prior, true) = ${pearson(pa, ta).toFixed(3)}`);
const fd = res.items.flatMap((it) => it.d), td = world.items.flatMap((it) => it.d), pd = prior.items.flatMap((it) => it.d);
console.log(`step recovery    corr(trained, true) = ${pearson(fd, td).toFixed(3)}   corr(prior, true) = ${pearson(pd, td).toFixed(3)}`);
console.log(`person recovery  mean corr(theta_hat, theta_true) = ${(AXES.map((_, k) => pearson(res.thetas.map((t) => t[k]), trainThetas.map((t) => t[k]))).reduce((s, v) => s + v, 0) / AXES.length).toFixed(3)}`);

const diag = itemDiagnostics(res.items, train, res.thetas);
const flagged = diag.filter((d) => d.r < 0.1).map((d) => d.id);
const flippedIds = [...world.flipped].map((i) => prior.items[i].id);
const caught = flippedIds.filter((id) => flagged.includes(id));
console.log(`bad-item detection: ${caught.length}/${flippedIds.length} reversed items flagged; ${flagged.length - caught.length} false alarms`);

const trained: Model = { ...prior, version: "synthetic-trained", items: res.items };
const testThetas = samplePopulation(NTEST, rng(7));
const names = AXES.map((a) => a.key.slice(0, 4));
const rows = [];
for (const [label, model] of [["prior", prior], ["trained", trained]] as const) {
  for (const mode of ["fast", "medium", "deep"] as const) {
    const row = evalAdaptive(model, world.items, testThetas, mode);
    row.label = `${label} ${mode}`;
    rows.push(row);
    if (label === "trained") {
      const rnd = evalRandom(model, world.items, testThetas, Math.round(row.meanQuestions));
      rnd.label = `trained random${Math.round(row.meanQuestions)}`;
      rows.push(rnd);
    }
  }
}
const full = evalFull(trained, world.items, testThetas);
full.label = "trained all";
rows.push(full);
console.log(`\nadaptive test on ${NTEST} fresh simulees (theta units: 1 = one population SD)\n` + formatRows(rows, names));

fs.mkdirSync(path.join(ROOT, "data/reports"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "data/reports/synthetic.json"), JSON.stringify({ rows, flagged, flippedIds, history: res.history }, null, 1));
