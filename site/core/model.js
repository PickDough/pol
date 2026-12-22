// GENERATED from src/core/model.ts by scripts/build-site.ts — do not edit
// Generalized Partial Credit Model (multidimensional).
//
// For a person at theta (R^8) and item with loadings a (R^8) and step params d (R^4):
//   z = a . theta                      ("agreement propensity")
//   logit_k = k*z - sum_{j<=k} d_j      for k = 0..4 (logit_0 = 0)
//   P(answer = k) = softmax(logit)_k
//
// This is a one-layer neural network: a = weights, d = biases, softmax output.
import { D, K } from "./axes.js";
import { dot } from "./linalg.js";

                       
             
               
                           
              
                                    
              
                                                                                       
                 
                 
                    
                        
 

                        
                  
                    
                
                
                                                   
                                                   
 

/** Category probabilities (length K). */
export function probs(item      , theta                   , out           = new Array(K))           {
  const z = dot(item.a, theta);
  let acc = 0;
  let max = 0;
  out[0] = 0;
  for (let k = 1; k < K; k++) {
    acc += item.d[k - 1];
    out[k] = k * z - acc;
    if (out[k] > max) max = out[k];
  }
  let s = 0;
  for (let k = 0; k < K; k++) {
    out[k] = Math.exp(out[k] - max);
    s += out[k];
  }
  for (let k = 0; k < K; k++) out[k] /= s;
  return out;
}

/** Mean and variance of the category index under the model. Var is the item's information scale. */
export function moments(p          )                                     {
  let m = 0;
  let m2 = 0;
  for (let k = 0; k < p.length; k++) {
    m += k * p[k];
    m2 += k * k * p[k];
  }
  return { mean: m, variance: Math.max(m2 - m * m, 1e-9) };
}

export function sample(p          , r              )         {
  let u = r();
  for (let k = 0; k < p.length; k++) {
    u -= p[k];
    if (u <= 0) return k;
  }
  return p.length - 1;
}

/** Default step parameters for an item with location `loc` (positive = harder to agree with). */
export function defaultSteps(loc        )           {
  return [-1.2, -0.4, 0.4, 1.2].map((t) => t + loc);
}

export const zeroTheta = ()           => new Array(D).fill(0);
