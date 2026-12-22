// SVG charts for the results page: profile radar (you vs your type) and the type map (economy × authority).
// Charts set user-facing text via textContent only.
import { phi } from "./core/linalg.js";

const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.append(e);
  return e;
};

// ---------- shared tooltip ----------
let tip;
function tooltip() {
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "tip";
    tip.hidden = true;
    document.body.append(tip);
  }
  return tip;
}
function showTip(target, value, label) {
  const t = tooltip();
  t.replaceChildren();
  const v = document.createElement("b");
  v.textContent = value;
  const l = document.createElement("span");
  l.textContent = label;
  t.append(v, l);
  t.hidden = false;
  const r = target.getBoundingClientRect();
  const tw = t.offsetWidth;
  t.style.left = `${Math.min(window.innerWidth - tw - 8, Math.max(8, r.left + r.width / 2 - tw / 2)) + window.scrollX}px`;
  t.style.top = `${r.top + window.scrollY - t.offsetHeight - 8}px`;
}
const hideTip = () => tip && (tip.hidden = true);
function hover(target, value, label) {
  target.setAttribute("tabindex", "0");
  target.setAttribute("role", "img");
  target.setAttribute("aria-label", `${label}: ${value}`);
  for (const ev of ["pointerenter", "focus"]) target.addEventListener(ev, () => showTip(target, value, label));
  for (const ev of ["pointerleave", "blur"]) target.addEventListener(ev, hideTip);
}

// ---------- radar ----------
/**
 * Radar of 8 axes. Each spoke runs from the negative pole (centre) to the positive pole (rim);
 * radius = percentile (normal CDF of theta), so the dashed ring is the population middle.
 * series: [{ theta, label, cls }]  axes: [{ name, neg, pos }]
 */
export function radar(container, axes, series, fmtValue) {
  const S = 340, C = S / 2, R = 118;
  const svg = el("svg", { viewBox: `0 0 ${S} ${S}`, class: "radar" });
  const n = axes.length;
  const ang = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n;
  const pt = (i, f) => [C + Math.cos(ang(i)) * R * f, C + Math.sin(ang(i)) * R * f];

  for (const f of [0.25, 0.5, 0.75, 1]) {
    el("polygon", { points: axes.map((_, i) => pt(i, f).join(",")).join(" "), class: f === 0.5 ? "grid mid" : "grid" }, svg);
  }
  axes.forEach((ax, i) => {
    const [x, y] = pt(i, 1);
    el("line", { x1: C, y1: C, x2: x, y2: y, class: "spoke" }, svg);
    const [lx, ly] = pt(i, 1.17);
    const t = el("text", { x: lx, y: ly, class: "axis-label", "text-anchor": Math.abs(lx - C) < 8 ? "middle" : lx > C ? "start" : "end", "dominant-baseline": "middle" }, svg);
    t.textContent = ax.pos;
  });
  for (const s of series) {
    const f = s.theta.map((v) => Math.max(0.03, phi(v)));
    el("polygon", { points: f.map((v, i) => pt(i, v).join(",")).join(" "), class: `shape ${s.cls}` }, svg);
  }
  // points + hover targets for the primary (first) series
  const main = series[0];
  main.theta.forEach((v, i) => {
    const [x, y] = pt(i, Math.max(0.03, phi(v)));
    el("circle", { cx: x, cy: y, r: 4.5, class: `pt ${main.cls}` }, svg);
    const hit = el("circle", { cx: x, cy: y, r: 14, class: "hit" }, svg);
    hover(hit, fmtValue(i, v), axes[i].name);
  });
  container.replaceChildren(svg);
}

// ---------- type map ----------
/**
 * Scatter on two axes (economy × authority). Types are grey context marks; "you" is the accent mark.
 * Only you and the top-ranked types carry direct labels; every type has a hover/focus tooltip.
 */
export function typeMap(container, { points, you, labels, xAxis, yAxis, youLabel }) {
  const W = 420, H = 330, P = 30;
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "map" });
  const ext = 3;
  const sx = (v) => P + ((Math.max(-ext, Math.min(ext, v)) + ext) / (2 * ext)) * (W - 2 * P);
  // authority (negative) at the top, liberty (positive) at the bottom — the classic compass layout
  const sy = (v) => P + ((Math.max(-ext, Math.min(ext, v)) + ext) / (2 * ext)) * (H - 2 * P);

  el("rect", { x: P, y: P, width: W - 2 * P, height: H - 2 * P, class: "frame" }, svg);
  el("line", { x1: sx(0), y1: P, x2: sx(0), y2: H - P, class: "zero" }, svg);
  el("line", { x1: P, y1: sy(0), x2: W - P, y2: sy(0), class: "zero" }, svg);
  const text = (x, y, str, cls, anchor = "start") => {
    const t = el("text", { x, y, class: cls, "text-anchor": anchor, "dominant-baseline": "middle" }, svg);
    t.textContent = str;
    return t;
  };
  // y poles above/below the frame; x poles at the ends of the horizontal midline
  text(W / 2, P - 12, `▲ ${yAxis.neg}`, "pole", "middle");
  text(W / 2, H - P + 12, `▼ ${yAxis.pos}`, "pole", "middle");
  text(P - 6, sy(0), `◀ ${xAxis.neg}`, "pole", "end");
  text(W - P + 6, sy(0), `${xAxis.pos} ▶`, "pole", "start");

  // simple label placement: try right, left, above, below; skip boxes that collide
  const placed = [];
  const charW = 6.1;
  const collides = (b) => placed.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
  const place = (x, y, str, r, cls) => {
    const w = str.length * charW, h = 13;
    const cands = [
      { x: x + r + 3, y: y - h / 2, a: "start" },
      { x: x - r - 3 - w, y: y - h / 2, a: "end" },
      { x: x - w / 2, y: y - r - 3 - h, a: "middle" },
      { x: x - w / 2, y: y + r + 3, a: "middle" },
    ];
    for (const c of cands) {
      const box = { x: c.x, y: c.y, w, h };
      if (!collides(box)) {
        placed.push(box);
        const tx = c.a === "start" ? c.x : c.a === "end" ? c.x + w : c.x + w / 2;
        text(tx, c.y + h / 2 + 1, str, cls, c.a);
        return;
      }
    }
  };

  const yx = sx(you.x), yy = sy(you.y);
  // reserve the marks themselves so labels avoid covering dots
  for (const p of points) placed.push({ x: sx(p.x) - 5, y: sy(p.y) - 5, w: 10, h: 10 });
  placed.push({ x: yx - 8, y: yy - 8, w: 16, h: 16 });

  for (const p of points) {
    el("circle", { cx: sx(p.x), cy: sy(p.y), r: 5, class: p.highlight ? "type hl" : "type" }, svg);
  }
  el("circle", { cx: yx, cy: yy, r: 8, class: "you" }, svg);
  place(yx, yy, youLabel, 8, "you-label");
  for (const p of points) if (labels.has(p.id)) place(sx(p.x), sy(p.y), p.name, 5, "type-label");
  for (const p of points) hover(el("circle", { cx: sx(p.x), cy: sy(p.y), r: 13, class: "hit" }, svg), p.name, p.caption);
  hover(el("circle", { cx: yx, cy: yy, r: 14, class: "hit" }, svg), youLabel, you.caption);
  container.replaceChildren(svg);
}
