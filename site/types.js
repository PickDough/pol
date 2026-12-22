// Political types: each type's centroid is the mean of its member archetype profiles (from the trained model).

// Match is scale-free: each type centroid may be stretched or shrunk (factor in [S_MIN, S_MAX]) to fit
// the person before measuring the remaining distance, so a strong profile and a mild profile pointing
// the same way both match their type well. Strength is reported separately (intensity).
// The "moderate" type is defined by being near the centre, so it is never stretched.
const S_MIN = 0.6;
const S_MAX = 1.8;
const K = 1;
// Variant: axes where the person differs from their (fitted) type by more than this.
const VARIANT_MIN = 0.7;

export function typeCentroids(model, typesDef) {
  const byName = new Map(model.ideologies.map((i) => [i.name, i.theta]));
  return typesDef.types
    .map((t) => {
      const ts = t.members.map((n) => byName.get(n)).filter(Boolean);
      if (!ts.length) return null;
      const c = ts[0].map((_, k) => ts.reduce((s, x) => s + x[k], 0) / ts.length);
      return { ...t, centroid: c };
    })
    .filter(Boolean);
}

const rms = (v) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

function fitType(theta, t) {
  const c = t.centroid;
  const scale = t.id === "moderate" ? 1 : Math.min(S_MAX, Math.max(S_MIN, dot(theta, c) / dot(c, c)));
  const residual = theta.map((v, i) => v - scale * c[i]);
  const dist = rms(residual);
  return { ...t, scale, residual, dist, match: Math.round(100 * Math.exp(-K * dist * dist)) };
}

/** Returns types ranked by fit, each with a 0..100 match score. */
export function rankTypes(theta, centroids) {
  return centroids.map((t) => fitType(theta, t)).sort((a, b) => a.dist - b.dist);
}

/** Up to n axes where the person departs most from their best type, as { axis, delta } (delta sign = direction). */
export function variantAxes(fit, n = 2) {
  return fit.residual
    .map((delta, axis) => ({ axis, delta }))
    .filter((x) => Math.abs(x.delta) > VARIANT_MIN)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, n);
}

/** How pronounced the profile is overall: 0 mild, 1 clear, 2 strong. */
export function intensity(theta) {
  const rms = Math.sqrt(theta.reduce((s, v) => s + v * v, 0) / theta.length);
  return rms < 0.45 ? 0 : rms < 0.9 ? 1 : 2;
}

/** The axes where the person is most pronounced, as { axisIndex, theta }. */
export function definingTraits(theta, n = 3) {
  return theta
    .map((t, i) => ({ axis: i, theta: t }))
    .sort((a, b) => Math.abs(b.theta) - Math.abs(a.theta))
    .slice(0, n)
    .filter((x) => Math.abs(x.theta) > 0.3);
}

/** Strength of a lean from theta (population percentile): 0 centre (<55%), 1 slight (<70%), 2 clear (<85%), 3 strong. */
export function leanLevel(theta) {
  const z = Math.abs(theta);
  return z < 0.126 ? 0 : z < 0.524 ? 1 : z < 1.036 ? 2 : 3;
}
