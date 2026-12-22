// GENERATED from src/core/select.ts by scripts/build-site.ts — do not edit
// Adaptive item selection: pick the question expected to shrink posterior variance the most,
// focusing on axes that are still imprecise.
import { D } from "./axes.js";
import { dot, matVec } from "./linalg.js";
import {            moments, probs } from "./model.js";
                                               

                                
                   
                                                                    
                     
                                                            
               
                     
 

export const primaryAxis = (item      )         => {
  let best = 0;
  for (let i = 1; i < D; i++) if (Math.abs(item.load[i]) > Math.abs(item.load[best])) best = i;
  return best;
};

/**
 * Score = weighted reduction of posterior variance after a rank-1 Fisher update (Sherman-Morrison):
 *   delta_trace_W = V * (Sigma a)^T W (Sigma a) / (1 + V * a^T Sigma a)
 */
export function scoreItem(item      , post           , weights          )         {
  const p = probs(item, post.theta);
  const { variance } = moments(p);
  const u = matVec(post.cov, item.a);
  let num = 0;
  for (let i = 0; i < D; i++) num += weights[i] * u[i] * u[i];
  return (variance * num) / (1 + variance * dot(item.a, u));
}

export function selectNext(pool        , asked        , post           , opt               )              {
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
