// A test session: ask -> answer -> update -> select, until the stopping rule fires.
import { AXES, D } from "./axes.ts";
import { estimate, type Posterior, priorPosterior, type Response } from "./estimate.ts";
import { phi, rng } from "./linalg.ts";
import type { Item, Model } from "./model.ts";
import { selectNext } from "./select.ts";

export type Mode = "fast" | "medium" | "deep";

export interface ModeConfig {
  minQuestions: number;
  maxQuestions: number;
  targetSE: number;
  minPerAxis: number;
}

export const MODES: Record<Mode, ModeConfig> = {
  fast: { minQuestions: 16, maxQuestions: 24, targetSE: 0.5, minPerAxis: 2 },
  medium: { minQuestions: 32, maxQuestions: 48, targetSE: 0.38, minPerAxis: 4 },
  deep: { minQuestions: 64, maxQuestions: 96, targetSE: 0.28, minPerAxis: 7 },
};

export class Session {
  readonly model: Model;
  readonly mode: Mode;
  readonly cfg: ModeConfig;
  readonly responses: Response[] = [];
  post: Posterior = priorPosterior();
  private rand: () => number;
  private topK: number;

  constructor(model: Model, mode: Mode, opts: { seed?: number; topK?: number; cfg?: Partial<ModeConfig> } = {}) {
    this.model = model;
    this.mode = mode;
    this.cfg = { ...MODES[mode], ...opts.cfg };
    this.rand = rng(opts.seed ?? Date.now());
    this.topK = opts.topK ?? 3;
  }

  get asked(): Item[] {
    return this.responses.map((r) => r.item);
  }

  get answeredCount(): number {
    return this.responses.filter((r) => r.answer !== null).length;
  }

  done(): boolean {
    const n = this.responses.length;
    if (n >= this.cfg.maxQuestions) return true;
    if (this.responses.length >= this.model.items.length) return true;
    if (this.answeredCount < this.cfg.minQuestions) return false;
    return this.post.se.every((s) => s <= this.cfg.targetSE);
  }

  next(): Item | null {
    if (this.done()) return null;
    const askedIds = new Set(this.responses.map((r) => r.item.id));
    const pool = this.model.items.filter((i) => !askedIds.has(i.id));
    return selectNext(pool, this.asked, this.post, {
      targetSE: this.cfg.targetSE,
      minPerAxis: this.cfg.minPerAxis,
      topK: this.topK,
      rand: this.rand,
    });
  }

  answer(item: Item, answer: number | null): void {
    this.responses.push({ item, answer });
    this.post = estimate(this.responses, this.post.theta);
  }

  undo(): Response | undefined {
    const r = this.responses.pop();
    this.post = this.responses.length ? estimate(this.responses) : priorPosterior();
    return r;
  }

  result(): AxisResult[] {
    return scoreAxes(this.post);
  }
}

export interface AxisResult {
  key: string;
  name: string;
  neg: string;
  pos: string;
  theta: number;
  se: number;
  /** 0..100 position toward `pos` (normal CDF of theta: percentile vs. the calibration population) */
  pct: number;
  lo: number;
  hi: number;
}

export function scoreAxes(post: Posterior): AxisResult[] {
  return AXES.map((ax, i) => ({
    ...ax,
    theta: post.theta[i],
    se: post.se[i],
    pct: 100 * phi(post.theta[i]),
    lo: 100 * phi(post.theta[i] - 1.645 * post.se[i]),
    hi: 100 * phi(post.theta[i] + 1.645 * post.se[i]),
  }));
}

export function nearestIdeologies(model: Model, theta: number[], n = 3): { name: string; dist: number }[] {
  if (!model.ideologies?.length) return [];
  return model.ideologies
    .map((id) => ({ name: id.name, dist: Math.sqrt(id.theta.reduce((s, t, i) => s + (t - theta[i]) ** 2, 0) / D) }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, n);
}
