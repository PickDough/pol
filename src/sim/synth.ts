// Synthetic data: invent a "true" world (item params + population), then generate answers from it.
import { AXIS_INDEX, D } from "../core/axes.ts";
import { cholesky, gaussian } from "../core/linalg.ts";
import { type Item, probs, sample } from "../core/model.ts";
import type { Dataset } from "../train/fit.ts";

/** Plausible axis correlations for the synthetic population (not a claim about reality). */
export function syntheticCorrelation(): number[][] {
  const R = Array.from({ length: D }, (_, i) => Array.from({ length: D }, (_, j) => (i === j ? 1 : 0)));
  const set = (a: string, b: string, r: number) => {
    R[AXIS_INDEX[a]][AXIS_INDEX[b]] = r;
    R[AXIS_INDEX[b]][AXIS_INDEX[a]] = r;
  };
  set("culture", "religion", 0.5);
  set("culture", "global", 0.4);
  set("culture", "ecology", 0.35);
  set("culture", "auth", 0.25);
  set("econ", "ecology", -0.3);
  set("global", "military", 0.3);
  set("econ", "culture", -0.2);
  return R;
}

export interface TrueWorld {
  items: Item[];
  /** indices of items whose true sign is flipped relative to the author's key (bad items) */
  flipped: Set<number>;
}

export function makeTrueWorld(prior: Item[], r: () => number, flipRate = 0.03): TrueWorld {
  const flipped = new Set<number>();
  const items = prior.map((it, i) => {
    const a = it.load.map((l) => (l === 0 ? 0 : l * Math.exp(0.35 * gaussian(r))));
    if (r() < flipRate) {
      flipped.add(i);
      for (let k = 0; k < D; k++) a[k] = -a[k];
    }
    if (r() < 0.15) {
      const k = Math.floor(r() * D);
      if (it.load[k] === 0) a[k] = 0.3 * gaussian(r);
    }
    const d = it.d.map((x) => x + 0.4 * gaussian(r));
    return { ...it, a, d };
  });
  return { items, flipped };
}

export function samplePopulation(n: number, r: () => number, R = syntheticCorrelation()): number[][] {
  const L = cholesky(R);
  return Array.from({ length: n }, () => {
    const z = Array.from({ length: D }, () => gaussian(r));
    // L z  (L is lower-triangular)
    return L.map((row) => row.reduce((s, v, j) => s + v * z[j], 0));
  });
}

export function simulateAnswers(items: Item[], thetas: number[][], r: () => number, missing = 0.03): Dataset {
  const p = new Array(5);
  return {
    responses: thetas.map((th) => items.map((it) => (r() < missing ? null : sample(probs(it, th, p), r)))),
  };
}

