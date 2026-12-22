// Renders a result as a 1200×630 PNG share card (canvas, no dependencies), styled like the site.
import { phi } from "./core/linalg.js";

const W = 1200, H = 630, SCALE = 2;

function palette() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n) => cs.getPropertyValue(n).trim();
  return {
    bg: v("--bg"), bg2: v("--bg2"), fg: v("--fg"), hi: v("--hi"), dim: v("--dim"),
    line: v("--line"), accent: v("--accent"), neg: v("--neg"), pos: v("--pos"),
    font: getComputedStyle(document.body).fontFamily,
  };
}

function wrap(ctx, text, maxW) {
  const words = text.split(" ");
  const lines = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * data: { brand, eyebrow, typeName, tagline, traits: [{text, sign}], axes: [{name, neg, pos, lean}],
 *         results: [{pct, lo, hi}], theta: number[], typeTheta: number[], axisPos: string[], footer, url }
 */
export async function renderCard(data) {
  const c = palette();
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  const font = (size, weight = 400) => `${weight} ${size}px ${c.font}`;

  // frame with the title on the border
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = c.line;
  ctx.lineWidth = 1;
  ctx.strokeRect(28.5, 36.5, W - 57, H - 73);
  ctx.font = font(18);
  const title = `─ ${data.brand} · ${data.eyebrow} `;
  const tw = ctx.measureText(title).width;
  ctx.fillStyle = c.bg;
  ctx.fillRect(44, 24, tw + 8, 26);
  ctx.fillStyle = c.accent;
  ctx.textBaseline = "middle";
  ctx.fillText(title, 48, 37);

  // left column: type
  const L = 64;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = c.hi;
  ctx.font = font(50, 700);
  ctx.fillText(data.typeName, L, 120);
  ctx.fillStyle = c.fg;
  ctx.font = font(20);
  let y = 158;
  for (const line of wrap(ctx, data.tagline, 600).slice(0, 2)) {
    ctx.fillText(line, L, y);
    y += 28;
  }
  // traits
  // traits: shrink to fit left of the radar labels (long in Ukrainian)
  const sep = " · ";
  let tsize = 18;
  const traitsWidth = () => {
    ctx.font = font(tsize);
    return data.traits.reduce((w, tr, i) => w + ctx.measureText(tr.text).width + (i ? ctx.measureText(sep).width : 0), 0);
  };
  while (tsize > 12 && traitsWidth() > 600) tsize--;
  ctx.font = font(tsize);
  let x = L;
  y += 10;
  data.traits.forEach((tr, i) => {
    if (i) {
      ctx.fillStyle = c.dim;
      ctx.fillText(sep, x, y);
      x += ctx.measureText(sep).width;
    }
    ctx.fillStyle = tr.sign > 0 ? c.pos : c.neg;
    ctx.fillText(tr.text, x, y);
    x += ctx.measureText(tr.text).width;
  });

  // axis bars
  const barX = L + 150, barW = 300, rowH = 33;
  y += 46;
  data.axes.forEach((ax, i) => {
    const r = data.results[i];
    const cy = y + i * rowH;
    ctx.font = font(16);
    ctx.fillStyle = c.hi;
    ctx.fillText(ax.name, L, cy + 5);
    // track, centre tick, band, point
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(barX, cy);
    ctx.lineTo(barX + barW, cy);
    ctx.stroke();
    ctx.strokeStyle = c.dim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(barX + barW / 2, cy - 7);
    ctx.lineTo(barX + barW / 2, cy + 7);
    ctx.stroke();
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(barX + (r.lo / 100) * barW, cy);
    ctx.lineTo(barX + (r.hi / 100) * barW, cy);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = c.hi;
    ctx.beginPath();
    ctx.arc(barX + (r.pct / 100) * barW, cy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.accent;
    // shrink long labels (e.g. Ukrainian "Виразно: Децентралізація") so they stay clear of the radar labels
    let size = 15;
    ctx.font = font(size);
    while (size > 10 && ctx.measureText(ax.lean).width > 150) ctx.font = font(--size);
    ctx.fillText(ax.lean, barX + barW + 16, cy + 5);
  });

  // right column: radar
  const C = { x: 930, y: 320 }, R = 165, n = data.theta.length;
  const ang = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n;
  const pt = (i, f) => [C.x + Math.cos(ang(i)) * R * f, C.y + Math.sin(ang(i)) * R * f];
  const poly = (fs) => {
    ctx.beginPath();
    fs.forEach((f, i) => (i ? ctx.lineTo(...pt(i, f)) : ctx.moveTo(...pt(i, f))));
    ctx.closePath();
  };
  ctx.lineWidth = 1;
  for (const f of [0.25, 0.5, 0.75, 1]) {
    ctx.strokeStyle = f === 0.5 ? c.dim : c.line;
    ctx.globalAlpha = f === 0.5 ? 0.6 : 1;
    poly(new Array(n).fill(f));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = c.line;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(C.x, C.y);
    ctx.lineTo(...pt(i, 1));
    ctx.stroke();
  }
  const f = (th) => th.map((v) => Math.max(0.03, phi(v)));
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = c.dim;
  ctx.lineWidth = 1.5;
  poly(f(data.typeTheta));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = c.accent;
  poly(f(data.theta));
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = 2;
  poly(f(data.theta));
  ctx.stroke();
  ctx.fillStyle = c.accent;
  f(data.theta).forEach((v, i) => {
    ctx.beginPath();
    ctx.arc(...pt(i, v), 4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.font = font(14);
  ctx.fillStyle = c.fg;
  ctx.textBaseline = "middle";
  data.axisPos.forEach((label, i) => {
    const [lx, ly] = pt(i, 1.16);
    ctx.textAlign = Math.abs(lx - C.x) < 8 ? "center" : lx > C.x ? "left" : "right";
    ctx.fillText(label, lx, ly);
  });
  ctx.textAlign = "left";

  // footer
  ctx.textBaseline = "alphabetic";
  ctx.font = font(15);
  ctx.fillStyle = c.dim;
  ctx.fillText(data.footer, L, H - 58);
  ctx.textAlign = "right";
  ctx.fillStyle = c.accent;
  ctx.fillText(data.url, W - 64, H - 58);
  ctx.textAlign = "left";

  return new Promise((res) => canvas.toBlob(res, "image/png"));
}
