// Training: fit item weights (a) and biases (d) to response data.
//
// Method: joint maximum a posteriori, alternating
//   1. persons: theta_n = argmax posterior given current items (Newton, see core/estimate.ts)
//   2. items:   Adam steps on mean log-likelihood + prior penalties, thetas fixed
//   3. rescale: standardize thetas per axis to mean 0 / sd 1, transform item params to match
//
// Constraints keep axes interpretable:
//   - authored loadings keep their sign (|a| >= MIN_A) and are pulled toward the author prior
//   - non-authored (cross) loadings are free but strongly shrunk toward 0
import { D, K } from "../core/axes.ts";
import { estimate, type Response } from "../core/estimate.ts";
import { type Item, moments, probs } from "../core/model.ts";

export interface Dataset {
  /** responses[n][i] = 0..4 or null, aligned with items */
  responses: (number | null)[][];
  labels?: string[];
}

export interface FitOptions {
  epochs: number;
  itemSteps: number;
  lr: number;
  lambdaPrimary: number;
  lambdaCross: number;
  lambdaSteps: number;
  log?: (msg: string) => void;
}

export const DEFAULT_FIT: FitOptions = {
  epochs: 25,
  itemSteps: 25,
  lr: 0.05,
  lambdaPrimary: 2,
  lambdaCross: 30,
  lambdaSteps: 1,
};

const MIN_A = 0.05;

export interface FitResult {
  items: Item[];
  thetas: number[][];
  logLik: number;
  history: { epoch: number; logLik: number }[];
}

export function personThetas(items: Item[], data: Dataset, warm?: number[][]): number[][] {
  return data.responses.map((row, n) => {
    const resp: Response[] = [];
    row.forEach((x, i) => x !== null && resp.push({ item: items[i], answer: x }));
    return estimate(resp, warm?.[n]).theta;
  });
}

export function logLikelihood(items: Item[], data: Dataset, thetas: number[][]): number {
  let ll = 0;
  let n = 0;
  const p = new Array(K);
  data.responses.forEach((row, pi) =>
    row.forEach((x, i) => {
      if (x === null) return;
      probs(items[i], thetas[pi], p);
      ll += Math.log(Math.max(p[x], 1e-12));
      n++;
    }),
  );
  return ll / Math.max(n, 1);
}

export function fit(initItems: Item[], data: Dataset, opt: FitOptions = DEFAULT_FIT): FitResult {
  const items: Item[] = initItems.map((it) => ({ ...it, a: it.a.slice(), d: it.d.slice() }));
  const prior = initItems.map((it) => ({ a: it.load.slice(), d: it.d.slice() }));
  const N = data.responses.length;
  const history: FitResult["history"] = [];
  let thetas: number[][] = personThetas(items, data);

  // Adam state per item
  const P = D + (K - 1);
  const m1 = items.map(() => new Array(P).fill(0));
  const m2 = items.map(() => new Array(P).fill(0));
  let t = 0;

  for (let epoch = 1; epoch <= opt.epochs; epoch++) {
    // ---- item step ----
    const p = new Array(K);
    for (let s = 0; s < opt.itemSteps; s++) {
      t++;
      items.forEach((it, i) => {
        const g = new Array(P).fill(0);
        let cnt = 0;
        for (let n = 0; n < N; n++) {
          const x = data.responses[n][i];
          if (x === null) continue;
          cnt++;
          const th = thetas[n];
          probs(it, th, p);
          const { mean } = moments(p);
          const r = x - mean;
          for (let k = 0; k < D; k++) g[k] += r * th[k];
          // d/d d_j log p_x = -1[x>=j] + P(X>=j)
          let tail = 0;
          for (let j = K - 1; j >= 1; j--) {
            tail += p[j];
            g[D + j - 1] += -(x >= j ? 1 : 0) + tail;
          }
        }
        if (cnt === 0) return;
        for (let k = 0; k < P; k++) g[k] /= cnt;
        // prior penalties (scaled by 1/cnt: more data -> weaker prior)
        for (let k = 0; k < D; k++) {
          const a0 = prior[i].a[k];
          if (a0 !== 0) g[k] -= (2 * opt.lambdaPrimary * (it.a[k] - a0)) / cnt;
          else g[k] -= (2 * opt.lambdaCross * it.a[k]) / cnt;
        }
        for (let j = 0; j < K - 1; j++) g[D + j] -= (2 * opt.lambdaSteps * (it.d[j] - prior[i].d[j])) / cnt;
        // Adam ascent
        for (let k = 0; k < P; k++) {
          m1[i][k] = 0.9 * m1[i][k] + 0.1 * g[k];
          m2[i][k] = 0.999 * m2[i][k] + 0.001 * g[k] * g[k];
          const step = (opt.lr * (m1[i][k] / (1 - 0.9 ** t))) / (Math.sqrt(m2[i][k] / (1 - 0.999 ** t)) + 1e-8);
          if (k < D) it.a[k] += step;
          else it.d[k - D] += step;
        }
        // sign constraints on authored loadings
        for (let k = 0; k < D; k++) {
          const a0 = prior[i].a[k];
          if (a0 > 0 && it.a[k] < MIN_A) it.a[k] = MIN_A;
          if (a0 < 0 && it.a[k] > -MIN_A) it.a[k] = -MIN_A;
        }
      });
    }

    // ---- person step ----
    thetas = personThetas(items, data, thetas);

    // ---- rescale to standard population (mean 0, sd 1 per axis) ----
    const mean = new Array(D).fill(0);
    const sd = new Array(D).fill(0);
    for (const th of thetas) for (let k = 0; k < D; k++) mean[k] += th[k] / N;
    for (const th of thetas) for (let k = 0; k < D; k++) sd[k] += (th[k] - mean[k]) ** 2 / N;
    for (let k = 0; k < D; k++) sd[k] = Math.sqrt(Math.max(sd[k], 1e-6));
    for (const th of thetas) for (let k = 0; k < D; k++) th[k] = (th[k] - mean[k]) / sd[k];
    for (const it of items) {
      let c = 0;
      for (let k = 0; k < D; k++) {
        c += it.a[k] * mean[k];
        it.a[k] *= sd[k];
      }
      // logit_k = k*(a'.theta' + c) - sum d_j  =>  d_j' = d_j - c
      for (let j = 0; j < K - 1; j++) it.d[j] -= c;
    }

    const ll = logLikelihood(items, data, thetas);
    history.push({ epoch, logLik: ll });
    opt.log?.(`epoch ${String(epoch).padStart(2)}  mean logLik/response ${ll.toFixed(4)}`);
  }

  return { items, thetas, logLik: history.at(-1)?.logLik ?? NaN, history };
}

/** Item diagnostics: correlation of each item's answers with the estimated score on its primary axis. */
export function itemDiagnostics(items: Item[], data: Dataset, thetas: number[][]) {
  return items.map((it, i) => {
    const m = it.load.map(Math.abs);
    const ax = m.indexOf(Math.max(...m));
    const sign = Math.sign(it.load[ax]);
    const xs: number[] = [];
    const ys: number[] = [];
    data.responses.forEach((row, n) => {
      if (row[i] !== null) {
        xs.push(row[i] as number);
        ys.push(sign * thetas[n][ax]);
      }
    });
    const crossMax = Math.max(...it.a.map((a, k) => (it.load[k] === 0 ? Math.abs(a) : 0)));
    return { id: it.id, axis: ax, r: pearson(xs, ys), aPrimary: it.a[ax], crossMax, n: xs.length };
  });
}

export function pearson(x: number[], y: number[]): number {
  const n = x.length;
  if (n < 3) return NaN;
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy || 1);
}
