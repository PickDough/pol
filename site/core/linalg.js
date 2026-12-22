// GENERATED from src/core/linalg.ts by scripts/build-site.ts — do not edit
// Tiny dense linear algebra for 8x8 matrices. Matrices are number[][].

export const zeros = (n        , m = n)             => Array.from({ length: n }, () => new Array(m).fill(0));
export const eye = (n        , s = 1)             => {
  const M = zeros(n);
  for (let i = 0; i < n; i++) M[i][i] = s;
  return M;
};
export const dot = (a                   , b                   )         => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
export const matVec = (M            , v                   )           => M.map((row) => dot(row, v));
export const clone = (M            )             => M.map((r) => r.slice());

/** Cholesky decomposition of a symmetric positive-definite matrix. Returns lower L with A = L L^T. */
export function cholesky(A            )             {
  const n = A.length;
  const L = zeros(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) L[i][i] = Math.sqrt(Math.max(s, 1e-12));
      else L[i][j] = s / L[j][j];
    }
  }
  return L;
}

/** Solve A x = b for SPD A. */
export function solveSPD(A            , b          )           {
  const L = cholesky(A);
  const n = b.length;
  const y = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i][k] * y[k];
    y[i] = s / L[i][i];
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
}

/** Inverse of an SPD matrix. */
export function invSPD(A            )             {
  const n = A.length;
  const cols = Array.from({ length: n }, (_, j) => solveSPD(A, Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))));
  return Array.from({ length: n }, (_, i) => cols.map((c) => c[i]));
}

/** Seeded PRNG (mulberry32). */
export function rng(seed        )               {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(r              )         {
  const u = Math.max(r(), 1e-12);
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Standard normal CDF. */
export function phi(x        )         {
  // Abramowitz-Stegun 7.1.26 via erf
  const t = 1 / (1 + 0.3275911 * (Math.abs(x) / Math.SQRT2));
  const y =
    1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}
