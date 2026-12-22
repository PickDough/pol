// Political types: each type's centroid is the mean of its member archetype profiles (from the trained model).
// Assignment: nearest centroid after shrinking centroids toward the centre (SHRINK), so ordinary,
// less extreme profiles still map to the type whose direction they lean in.
// Intensity (how pronounced the profile is) is reported separately.

const SHRINK = 0.6;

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

const rmsDist = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);

/** Returns types ranked by fit, each with a 0..100 match score. */
export function rankTypes(theta, centroids) {
  return centroids
    .map((t) => {
      const d = rmsDist(theta, t.centroid.map((v) => v * SHRINK));
      return { ...t, dist: d, match: Math.round(100 * Math.exp(-d * d)) };
    })
    .sort((a, b) => a.dist - b.dist);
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
