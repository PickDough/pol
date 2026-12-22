// Adaptive item selection: pick the question expected to shrink posterior variance the most,
// focusing on axes that are still imprecise.
import { D } from "./axes.ts";
import { dot, matVec } from "./linalg.ts";
import { type Item, moments, probs } from "./model.ts";
import type { Posterior } from "./estimate.ts";

export interface SelectOptions {
  targetSE: number;
  /** minimum number of questions whose primary axis is each axis */
  minPerAxis: number;
  /** randomize among near-best items (0 = deterministic) */
  topK: number;
  rand: () => number;
}

export const primaryAxis = (item: Item): number => {
  let best = 0;
  for (let i = 1; i < D; i++) if (Math.abs(item.load[i]) > Math.abs(item.load[best])) best = i;
  return best;
};

/**
 * Score = weighted reduction of posterior variance after a rank-1 Fisher update (Sherman-Morrison):
 *   delta_trace_W = V * (Sigma a)^T W (Sigma a) / (1 + V * a^T Sigma a)
 */
export function scoreItem(item: Item, post: Posterior, weights: number[]): number {
  const p = probs(item, post.theta);
  const { variance } = moments(p);
  const u = matVec(post.cov, item.a);
  let num = 0;
  for (let i = 0; i < D; i++) num += weights[i] * u[i] * u[i];
  return (variance * num) / (1 + variance * dot(item.a, u));
}

export function selectNext(pool: Item[], asked: Item[], post: Posterior, opt: SelectOptions): Item | null {
  if (pool.length === 0) return null;
  const counts = new Array(D).fill(0);
  for (const it of asked) counts[primaryAxis(it)]++;
  // Axes above target get low weight; axes below their minimum count get a boost.
  const weights = post.se.map((se, i) => (se > opt.targetSE ? 1 : 0.15) * (counts[i] < opt.minPerAxis ? 3 : 1));

  const scored = pool.map((item) => {
    const s = scoreItem(item, post, weights);
    return { item, s };
  });
  scored.sort((x, y) => y.s - x.s);
  const best = scored[0].s;
  const near = scored.slice(0, Math.max(1, opt.topK)).filter((x) => x.s >= 0.85 * best);
  return near[Math.floor(opt.rand() * near.length)].item;
}
