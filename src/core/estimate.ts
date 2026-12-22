// Posterior estimate of a person's position: MAP via Newton's method + Laplace covariance.
import { D } from "./axes.ts";
import { eye, invSPD, solveSPD } from "./linalg.ts";
import { type Item, moments, probs } from "./model.ts";

export interface Response {
  item: Item;
  /** 0..4, or null for skipped */
  answer: number | null;
}

export interface Posterior {
  theta: number[];
  /** posterior covariance */
  cov: number[][];
  /** standard error per axis */
  se: number[];
}

const PRIOR_PRECISION = 1; // theta ~ N(0, I)
const CLAMP = 4;

export function estimate(responses: Response[], start?: number[]): Posterior {
  const theta = start ? start.slice() : new Array(D).fill(0);
  const p = new Array(5);
  let H = eye(D, PRIOR_PRECISION);
  const answered = responses.filter((r) => r.answer !== null);

  for (let iter = 0; iter < 30; iter++) {
    const g = theta.map((t) => -PRIOR_PRECISION * t);
    H = eye(D, PRIOR_PRECISION); // negative Hessian
    for (const { item, answer } of answered) {
      probs(item, theta, p);
      const { mean, variance } = moments(p);
      const r = (answer as number) - mean;
      const a = item.a;
      for (let i = 0; i < D; i++) {
        if (a[i] === 0) continue;
        g[i] += r * a[i];
        for (let j = 0; j < D; j++) if (a[j] !== 0) H[i][j] += variance * a[i] * a[j];
      }
    }
    const step = solveSPD(H, g);
    let maxStep = 0;
    for (let i = 0; i < D; i++) maxStep = Math.max(maxStep, Math.abs(step[i]));
    const damp = maxStep > 1 ? 1 / maxStep : 1;
    for (let i = 0; i < D; i++) theta[i] = Math.max(-CLAMP, Math.min(CLAMP, theta[i] + damp * step[i]));
    if (maxStep < 1e-5) break;
  }
  // recompute precision at the final theta
  H = eye(D, PRIOR_PRECISION);
  for (const { item } of answered) {
    const { variance } = moments(probs(item, theta, p));
    for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) H[i][j] += variance * item.a[i] * item.a[j];
  }
  const cov = invSPD(H);
  return { theta, cov, se: cov.map((row, i) => Math.sqrt(row[i])) };
}

export const priorPosterior = (): Posterior => ({ theta: new Array(D).fill(0), cov: eye(D), se: new Array(D).fill(1) });
