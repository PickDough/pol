// GENERATED from src/core/engine.ts by scripts/build-site.ts — do not edit
// A test session: ask -> answer -> update -> select, until the stopping rule fires.
import { AXES, D } from "./axes.js";
import { estimate,                 priorPosterior,               } from "./estimate.js";
import { phi, rng } from "./linalg.js";
                                              
import { selectNext } from "./select.js";

                                              

                             
                       
                       
                   
                     
 

export const MODES                           = {
  fast: { minQuestions: 16, maxQuestions: 24, targetSE: 0.5, minPerAxis: 2 },
  medium: { minQuestions: 32, maxQuestions: 48, targetSE: 0.38, minPerAxis: 4 },
  deep: { minQuestions: 64, maxQuestions: 96, targetSE: 0.28, minPerAxis: 7 },
};

export class Session {
           model       ;
           mode      ;
           cfg            ;
           responses             = [];
  post            = priorPosterior();
          rand              ;
          topK        ;

  constructor(model       , mode      , opts                                                              = {}) {
    this.model = model;
    this.mode = mode;
    this.cfg = { ...MODES[mode], ...opts.cfg };
    this.rand = rng(opts.seed ?? Date.now());
    this.topK = opts.topK ?? 3;
  }

  get asked()         {
    return this.responses.map((r) => r.item);
  }

  get answeredCount()         {
    return this.responses.filter((r) => r.answer !== null).length;
  }

  done()          {
    const n = this.responses.length;
    if (n >= this.cfg.maxQuestions) return true;
    if (this.responses.length >= this.model.items.length) return true;
    if (this.answeredCount < this.cfg.minQuestions) return false;
    return this.post.se.every((s) => s <= this.cfg.targetSE);
  }

  next()              {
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

  answer(item      , answer               )       {
    this.responses.push({ item, answer });
    this.post = estimate(this.responses, this.post.theta);
  }

  undo()                       {
    const r = this.responses.pop();
    this.post = this.responses.length ? estimate(this.responses) : priorPosterior();
    return r;
  }

  result()               {
    return scoreAxes(this.post);
  }
}

                             
              
               
              
              
                
             
                                                                                                      
              
             
             
 

export function scoreAxes(post           )               {
  return AXES.map((ax, i) => ({
    ...ax,
    theta: post.theta[i],
    se: post.se[i],
    pct: 100 * phi(post.theta[i]),
    lo: 100 * phi(post.theta[i] - 1.645 * post.se[i]),
    hi: 100 * phi(post.theta[i] + 1.645 * post.se[i]),
  }));
}

export function nearestIdeologies(model       , theta          , n = 3)                                   {
  if (!model.ideologies?.length) return [];
  return model.ideologies
    .map((id) => ({ name: id.name, dist: Math.sqrt(id.theta.reduce((s, t, i) => s + (t - theta[i]) ** 2, 0) / D) }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, n);
}
