// UI for the adaptive test. Plain ES modules, no build step besides scripts/build-site.ts (which generates ./core).
import { AXES } from "./core/axes.js";
import { MODES, Session, nearestIdeologies, scoreAxes } from "./core/engine.js";

const STORE_KEY = "eightaxes.session.v1";
const LANG_KEY = "eightaxes.lang";
const app = document.getElementById("app");
const footer = document.getElementById("footer");

const [model, UI, UK_ITEMS] = await Promise.all(
  ["model.json", "i18n/ui.json", "i18n/items.uk.json"].map((f) => fetch(f).then((r) => r.json())),
);
const byId = new Map(model.items.map((it) => [it.id, it]));

let lang = localStorage.getItem(LANG_KEY) || (navigator.language?.toLowerCase().startsWith("uk") ? "uk" : "en");
let session = null;
let startedAt = null;
let view = "intro"; // intro | quiz | results | shared
let shared = null;

// ---------- helpers ----------
const t = () => UI[lang];
const fmt = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const itemText = (it) => (lang === "uk" ? UK_ITEMS[it.id] ?? it.text : it.text);
const profileName = (n) => (lang === "uk" ? t().profiles[n] ?? n : n);

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 1800);
}

function saveProgress() {
  if (!session) return;
  localStorage.setItem(
    STORE_KEY,
    JSON.stringify({
      mode: session.mode,
      modelVersion: model.version,
      startedAt,
      answers: session.responses.map((r) => ({ id: r.item.id, answer: r.answer })),
      done: session.done(),
    }),
  );
}

function loadProgress() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (!s || s.modelVersion !== model.version || !s.answers?.length) return null;
    return s;
  } catch {
    return null;
  }
}

function startSession(mode, saved) {
  session = new Session(model, mode);
  startedAt = saved?.startedAt ?? new Date().toISOString();
  for (const a of saved?.answers ?? []) if (byId.has(a.id)) session.answer(byId.get(a.id), a.answer);
  view = session.done() ? "results" : "quiz";
  saveProgress();
  render();
}

// ---------- language ----------
function setLang(l) {
  lang = l;
  localStorage.setItem(LANG_KEY, l);
  render();
}
document.querySelectorAll(".lang button").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang)));

// ---------- views ----------
function renderIntro() {
  const saved = loadProgress();
  const resume =
    saved && !saved.done
      ? `<div class="card resume"><span>${esc(fmt(t().resume, { n: saved.answers.length }))}</span>
           <span class="btn-row" style="margin:0">
             <button class="btn primary" data-act="resume">${esc(t().resumeYes)}</button>
             <button class="btn" data-act="discard">${esc(t().resumeNo)}</button>
           </span></div>`
      : "";
  app.innerHTML = `
    <h1>${esc(t().title)}</h1>
    <p class="lead">${esc(t().tagline)}</p>
    ${resume}
    <h2>${esc(t().chooseMode)}</h2>
    <div class="modes">
      ${Object.keys(MODES)
        .map((m) => `<button class="mode" data-mode="${m}"><b>${esc(t().modes[m].name)}</b><span>${esc(t().modes[m].desc)}</span></button>`)
        .join("")}
    </div>
    <h2>${esc(t().aboutTitle)}</h2>
    <div class="about">${t().about.map((p) => `<p>${esc(p)}</p>`).join("")}</div>`;
  app.querySelectorAll("[data-mode]").forEach((b) =>
    b.addEventListener("click", () => {
      localStorage.removeItem(STORE_KEY);
      startSession(b.dataset.mode);
    }),
  );
  app.querySelector('[data-act="resume"]')?.addEventListener("click", () => startSession(saved.mode, saved));
  app.querySelector('[data-act="discard"]')?.addEventListener("click", () => {
    localStorage.removeItem(STORE_KEY);
    render();
  });
}

let current = null;
function renderQuiz() {
  current = session.next();
  if (!current) {
    view = "results";
    saveProgress();
    return render();
  }
  const n = session.responses.length + 1;
  const max = session.cfg.maxQuestions;
  // average per-axis progress toward the mode's precision target
  const target = session.cfg.targetSE;
  const precision = Math.round(
    (100 * session.post.se.reduce((s, se) => s + Math.max(0, Math.min(1, (1 - se) / (1 - target))), 0)) / session.post.se.length,
  );
  app.innerHTML = `
    <div class="meta">
      <span>${esc(fmt(t().question, { n, max }))}</span>
      <span class="precision">${esc(t().precision)} <i><b style="width:${precision}%"></b></i> ${precision}%</span>
    </div>
    <div class="progress"><div style="width:${(100 * (n - 1)) / max}%"></div></div>
    <p class="question">${esc(itemText(current))}</p>
    <div class="answers">
      ${t().likert.map((label, i) => `<button data-ans="${i}"><span class="dot"></span>${esc(label)}</button>`).join("")}
    </div>
    <div class="subactions">
      <button class="link" data-act="back" ${session.responses.length ? "" : "disabled"}>← ${esc(t().back)}</button>
      <button class="link" data-act="skip">${esc(t().skip)} →</button>
    </div>
    <p class="hint">${esc(t().keysHint)}</p>`;
  app.querySelectorAll("[data-ans]").forEach((b) => b.addEventListener("click", () => answer(Number(b.dataset.ans), b)));
  app.querySelector('[data-act="skip"]').addEventListener("click", () => answer(null));
  app.querySelector('[data-act="back"]').addEventListener("click", back);
}

let busy = false;
function answer(value, btn) {
  if (busy || !current) return;
  busy = true;
  btn?.classList.add("picked");
  setTimeout(() => {
    session.answer(current, value);
    saveProgress();
    busy = false;
    render();
  }, btn ? 140 : 0);
}

function back() {
  if (!session?.responses.length) return;
  session.undo();
  saveProgress();
  render();
}

document.addEventListener("keydown", (e) => {
  if (view !== "quiz" || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^[1-5]$/.test(e.key)) answer(Number(e.key) - 1, app.querySelector(`[data-ans="${Number(e.key) - 1}"]`));
  else if (e.key === "s" || e.key === "S") answer(null);
  else if (e.key === "ArrowLeft" || e.key === "Backspace") {
    e.preventDefault();
    back();
  }
});

function axisRows(results) {
  return results
    .map((r) => {
      const ax = t().axes[r.key];
      const lean =
        Math.abs(r.pct - 50) < 5
          ? t().centre
          : fmt(t().leanTo, { pole: r.pct >= 50 ? ax.pos : ax.neg, pct: Math.round(r.pct >= 50 ? r.pct : 100 - r.pct) });
      return `
      <div class="axis">
        <div class="axis-head"><b>${esc(ax.name)}</b><span>${esc(lean)}</span></div>
        <div class="axis-bar">
          <span class="l">${esc(ax.neg)}</span>
          <div class="track" role="img" aria-label="${esc(`${ax.name}: ${lean}`)}">
            <div class="band" style="left:${r.lo}%;width:${Math.max(r.hi - r.lo, 1)}%"></div>
            <div class="mid"></div>
            <div class="pt" style="left:${r.pct}%"></div>
          </div>
          <span class="r">${esc(ax.pos)}</span>
        </div>
      </div>`;
    })
    .join("");
}

function profileList(theta) {
  const near = nearestIdeologies(model, theta, 3);
  if (!near.length) return "";
  return `
    <h2>${esc(t().closest)}</h2>
    <p class="muted">${esc(t().closestHint)}</p>
    <ul class="profiles">${near
      .map((p) => `<li><span>${esc(profileName(p.name))}</span><span class="sim">${Math.round(100 * Math.exp(-p.dist))}%</span></li>`)
      .join("")}</ul>`;
}

function shareHash(post, mode) {
  const enc = (xs, s) => xs.map((v) => Math.round(v * s)).join(",");
  return `#r=${mode};${enc(post.theta, 100)};${enc(post.se, 100)}`;
}

function renderResults() {
  const results = session.result();
  app.innerHTML = `
    <h1>${esc(t().resultsTitle)}</h1>
    <p class="muted">${esc(t().resultsHint)} · ${esc(fmt(t().answered, { n: session.answeredCount }))} · ${esc(t().modes[session.mode].name)}</p>
    <div class="card">${axisRows(results)}</div>
    ${profileList(session.post.theta)}
    <div class="btn-row">
      <button class="btn primary" data-act="share">${esc(t().share)}</button>
      <button class="btn" data-act="download">${esc(t().download)}</button>
      ${session.mode !== "deep" ? `<button class="btn" data-act="deeper">${esc(t().deeper)}</button>` : ""}
      <button class="btn" data-act="again">${esc(t().again)}</button>
    </div>`;
  app.querySelector('[data-act="share"]').addEventListener("click", async () => {
    const url = location.href.split("#")[0] + shareHash(session.post, session.mode);
    try {
      await navigator.clipboard.writeText(url);
      toast(t().copied);
    } catch {
      prompt("", url);
    }
  });
  app.querySelector('[data-act="download"]').addEventListener("click", download);
  app.querySelector('[data-act="again"]').addEventListener("click", () => {
    localStorage.removeItem(STORE_KEY);
    session = null;
    view = "intro";
    render();
  });
  app.querySelector('[data-act="deeper"]')?.addEventListener("click", () => {
    // keep answers, continue in a longer mode
    const next = session.mode === "fast" ? "medium" : "deep";
    const answers = session.responses.map((r) => ({ id: r.item.id, answer: r.answer }));
    startSession(next, { startedAt, answers });
  });
}

function download() {
  const likertEn = UI.en.likert;
  const data = {
    startedAt,
    savedAt: new Date().toISOString(),
    status: "complete",
    mode: session.mode,
    lang,
    model: { file: "site/model.json", version: model.version },
    answers: session.responses.map((r, i) => ({
      n: i + 1,
      id: r.item.id,
      text: r.item.text,
      answer: r.answer,
      answerLabel: r.answer === null ? "skip" : likertEn[r.answer],
    })),
    result: session.result().map((r) => ({ axis: r.key, theta: +r.theta.toFixed(3), se: +r.se.toFixed(3), pct: +r.pct.toFixed(1) })),
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
  a.download = `8axes-${session.mode}-${(startedAt || "").replace(/[:.]/g, "-")}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function parseShared() {
  const m = location.hash.match(/^#r=(\w+);([-\d,]+);([-\d,]+)$/);
  if (!m) return null;
  const theta = m[2].split(",").map((v) => Number(v) / 100);
  const se = m[3].split(",").map((v) => Number(v) / 100);
  if (theta.length !== AXES.length || se.length !== AXES.length || [...theta, ...se].some((v) => !Number.isFinite(v))) return null;
  return { mode: m[1] in MODES ? m[1] : "medium", post: { theta, se } };
}

function renderShared() {
  app.innerHTML = `
    <h1>${esc(t().sharedTitle)}</h1>
    <p class="muted">${esc(t().sharedHint)} · ${esc(t().modes[shared.mode].name)}</p>
    <div class="card">${axisRows(scoreAxes(shared.post))}</div>
    ${profileList(shared.post.theta)}
    <div class="btn-row"><button class="btn primary" data-act="take">${esc(t().takeTest)}</button></div>`;
  app.querySelector('[data-act="take"]').addEventListener("click", () => {
    history.replaceState(null, "", location.pathname);
    shared = null;
    view = "intro";
    render();
  });
}

function renderFooter() {
  footer.innerHTML = `
    <p>${esc(t().privacy)}</p>
    <p>${esc(t().sources)}: <a href="https://github.com/8values/8values.github.io">8values</a> ·
      <a href="https://github.com/SapplyValues/SapplyValues.github.io">SapplyValues</a> ·
      <a href="https://github.com/9Axes/9axes.github.io">9Axes</a> ·
      <a href="https://github.com/LeftValues/leftvalues.github.io">LeftValues</a> (MIT)</p>
    <p>${esc(fmt(t().modelInfo, { version: model.version, n: model.items.length }))}</p>`;
}

function render() {
  document.documentElement.lang = t().htmlLang;
  document.title = t().title;
  document.querySelectorAll(".lang button").forEach((b) => b.classList.toggle("on", b.dataset.lang === lang));
  if (view === "quiz") renderQuiz();
  else if (view === "results") renderResults();
  else if (view === "shared") renderShared();
  else renderIntro();
  renderFooter();
  document.activeElement?.blur?.();
  window.scrollTo({ top: 0 });
}

document.getElementById("brand").addEventListener("click", (e) => {
  e.preventDefault();
  history.replaceState(null, "", location.pathname);
  shared = null;
  session = null; // progress is saved; the intro offers to resume
  view = "intro";
  render();
});

shared = parseShared();
if (shared) view = "shared";
render();
