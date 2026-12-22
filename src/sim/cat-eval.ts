// Evaluate the adaptive test: simulate test-takers with known positions, measure recovery error.
import { D } from "../core/axes.ts";
import { type Mode, Session } from "../core/engine.ts";
import { estimate, type Response } from "../core/estimate.ts";
import { rng } from "../core/linalg.ts";
import { type Item, type Model, probs, sample } from "../core/model.ts";
import { pearson } from "../train/fit.ts";

/** Answer source: returns 0..4 or null for a given item. */
export type Oracle = (item: Item, idx: number) => number | null;

export interface EvalRow {
  label: string;
  meanQuestions: number;
  rmse: number;
  rmsePerAxis: number[];
  corr: number;
}

export function summarize(label: string, est: number[][], truth: number[][], lengths: number[]): EvalRow {
  const rmsePerAxis = Array.from({ length: D }, (_, k) =>
    Math.sqrt(est.reduce((s, e, n) => s + (e[k] - truth[n][k]) ** 2, 0) / est.length),
  );
  const corrs = Array.from({ length: D }, (_, k) => pearson(est.map((e) => e[k]), truth.map((t) => t[k])));
  return {
    label,
    meanQuestions: lengths.reduce((s, v) => s + v, 0) / lengths.length,
    rmse: Math.sqrt(rmsePerAxis.reduce((s, v) => s + v * v, 0) / D),
    rmsePerAxis,
    corr: corrs.reduce((s, v) => s + v, 0) / D,
  };
}

/** Run adaptive sessions. `truthItems` generate answers (may differ from the model the test uses). */
export function evalAdaptive(model: Model, truthItems: Item[], thetas: number[][], mode: Mode, seed = 1): EvalRow {
  const r = rng(seed);
  const p = new Array(5);
  const idx = new Map(model.items.map((it, i) => [it.id, i]));
  const est: number[][] = [];
  const lens: number[] = [];
  thetas.forEach((th, n) => {
    const s = new Session(model, mode, { seed: seed * 1000 + n });
    for (let q = s.next(); q; q = s.next()) s.answer(q, sample(probs(truthItems[idx.get(q.id)!], th, p), r));
    est.push(s.post.theta);
    lens.push(s.responses.length);
  });
  return summarize(`adaptive ${mode}`, est, thetas, lens);
}

/** Baseline: same number of questions, picked at random with an equal count per axis where possible. */
export function evalRandom(model: Model, truthItems: Item[], thetas: number[][], nQ: number, seed = 2): EvalRow {
  const r = rng(seed);
  const p = new Array(5);
  const est: number[][] = [];
  thetas.forEach((th) => {
    const order = model.items.map((_, i) => i).sort(() => r() - 0.5).slice(0, nQ);
    const resp: Response[] = order.map((i) => ({ item: model.items[i], answer: sample(probs(truthItems[i], th, p), r) }));
    est.push(estimate(resp).theta);
  });
  return summarize(`random ${nQ}q`, est, thetas, thetas.map(() => nQ));
}

/** Upper bound: answer every item. */
export function evalFull(model: Model, truthItems: Item[], thetas: number[][], seed = 3): EvalRow {
  const r = rng(seed);
  const p = new Array(5);
  const est = thetas.map((th) =>
    estimate(model.items.map((it, i) => ({ item: it, answer: sample(probs(truthItems[i], th, p), r) }))).theta,
  );
  return summarize(`all ${model.items.length}q`, est, thetas, thetas.map(() => model.items.length));
}

export function formatRows(rows: EvalRow[], axisNames: string[]): string {
  const head = `${"run".padEnd(18)} ${"avg q".padStart(6)} ${"RMSE".padStart(6)} ${"corr".padStart(6)}   per-axis RMSE (${axisNames.join(" ")})`;
  return [
    head,
    ...rows.map(
      (r) =>
        `${r.label.padEnd(18)} ${r.meanQuestions.toFixed(1).padStart(6)} ${r.rmse.toFixed(3).padStart(6)} ${r.corr.toFixed(3).padStart(6)}   ${r.rmsePerAxis.map((v) => v.toFixed(2)).join(" ")}`,
    ),
  ].join("\n");
}


/** Replay recorded answers through the adaptive test. Truth = estimate from all of that person's answers. */
export function evalReplay(model: Model, rows: (number | null)[][], truth: number[][], mode: Mode, seed = 5): EvalRow {
  const idx = new Map(model.items.map((it, i) => [it.id, i]));
  const est: number[][] = [];
  const lens: number[] = [];
  rows.forEach((row, n) => {
    const s = new Session(model, mode, { seed: seed * 1000 + n });
    for (let q = s.next(); q; q = s.next()) s.answer(q, row[idx.get(q.id)!]);
    est.push(s.post.theta);
    lens.push(s.responses.length);
  });
  return summarize(`replay ${mode}`, est, truth, lens);
}
