// /pol/ web UI — terminal / nvim style. Every action has a key; everything is also clickable.
import { AXES } from "./core/axes.js";
import { MODES, Session, scoreAxes } from "./core/engine.js";
import { phi } from "./core/linalg.js";
import { radar, typeMap } from "./charts.js";
import { renderCard } from "./sharecard.js";
import { definingTraits, intensity, leanLevel, rankTypes, typeCentroids, variantAxes } from "./types.js";

const BRAND = "/pol/";
const STORE_KEY = "eightaxes.session.v1";
const LANG_KEY = "eightaxes.lang";
const $ = (id) => document.getElementById(id);
const app = $("app");

const [model, UI, UK_ITEMS, TYPES, FIGURES] = await Promise.all(
  ["model.json", "i18n/ui.json", "i18n/items.uk.json", "i18n/types.json", "i18n/figures.json"].map((f) =>
    fetch(f).then((r) => (r.ok ? r.json() : {})),
  ),
);
const byId = new Map(model.items.map((it) => [it.id, it]));
const CENTROIDS = typeCentroids(model, TYPES);
const MODE_KEYS = { fast: "f", medium: "m", deep: "d" };

const state = {
  lang: localStorage.getItem(LANG_KEY) || (navigator.language?.toLowerCase().startsWith("uk") ? "uk" : "en"),
  view: "home", // home | quiz | result | shared
  session: null,
  startedAt: null,
  shared: null,
  cursor: 0, // selected row in lists (home modes, quiz answers)
  current: null, // current quiz item
  help: false,
  cmd: null, // command-line text when open
  msg: null, // { text, error }
};

// ---------- helpers ----------
const t = () => UI[state.lang];
const fmt = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const itemText = (it) => (state.lang === "uk" ? UK_ITEMS[it.id] ?? it.text : it.text);
const typeText = (id) => TYPES[state.lang]?.[id] ?? TYPES.en[id];
const years = (y) => (state.lang === "uk" ? y.replace("BCE", "до н. е.") : y);
const key = (k, label, act) => `<button class="key" data-act="${act}"><kbd>${esc(k)}</kbd> ${esc(label)}</button>`;
const panel = (title, body, cls = "") => `<section class="panel ${cls}"><h2 class="ptitle">${esc(title)}</h2>${body}</section>`;

function say(text, error = false) {
  state.msg = { text, error };
  renderChrome();
  clearTimeout(say.timer);
  say.timer = setTimeout(() => {
    state.msg = null;
    renderChrome();
  }, 2500);
}

// ---------- persistence ----------
function saveProgress() {
  const s = state.session;
  if (!s) return;
  localStorage.setItem(
    STORE_KEY,
    JSON.stringify({
      mode: s.mode,
      modelVersion: model.version,
      startedAt: state.startedAt,
      answers: s.responses.map((r) => ({ id: r.item.id, answer: r.answer })),
      done: s.done(),
    }),
  );
}
function loadProgress() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    return s && s.modelVersion === model.version && s.answers?.length ? s : null;
  } catch {
    return null;
  }
}

// ---------- actions ----------
const actions = {
  start(mode, saved) {
    const s = new Session(model, mode);
    state.session = s;
    state.startedAt = saved?.startedAt ?? new Date().toISOString();
    for (const a of saved?.answers ?? []) if (byId.has(a.id)) s.answer(byId.get(a.id), a.answer);
    state.cursor = 2;
    go(s.done() ? "result" : "quiz");
    saveProgress();
  },
  newTest(mode) {
    localStorage.removeItem(STORE_KEY);
    actions.start(mode);
  },
  fast: () => actions.newTest("fast"),
  medium: () => actions.newTest("medium"),
  deep: () => actions.newTest("deep"),
  resume() {
    const saved = loadProgress();
    if (saved && !saved.done) actions.start(saved.mode, saved);
  },
  last() {
    const saved = loadProgress();
    if (saved?.done) actions.start(saved.mode, saved);
  },
  discard() {
    localStorage.removeItem(STORE_KEY);
    render();
  },
  home() {
    history.replaceState(null, "", location.pathname);
    state.shared = null;
    state.session = null;
    state.cursor = 0;
    go("home");
  },
  answer(v) {
    const s = state.session;
    if (state.view !== "quiz" || !s || !state.current) return;
    s.answer(state.current, v);
    saveProgress();
    state.cursor = 2;
    render();
  },
  skip: () => actions.answer(null),
  undo() {
    const s = state.session;
    if (state.view !== "quiz" || !s?.responses.length) return;
    const r = s.undo();
    // Show the undone question again instead of a freshly picked one.
    state.current = r.item;
    state.currentFor = s;
    state.currentAt = s.responses.length;
    saveProgress();
    render();
  },
  async yank() {
    const s = state.session;
    if (!s) return;
    const url = location.href.split("#")[0] + shareHash(s.post, s.mode);
    try {
      await navigator.clipboard.writeText(url);
      say(t().copied);
    } catch {
      prompt("", url);
    }
  },
  write: () => state.session && download(),
  async png() {
    const cur = state.view === "shared" ? state.shared : state.view === "result" ? state.session : null;
    if (!cur) return;
    say(t().pngWorking);
    const blob = await shareCard(cur.post, cur.mode);
    const file = new File([blob], `pol-${rankTypes(cur.post.theta, CENTROIDS)[0].id}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ files: [file], title: BRAND });
        return say(t().pngShared);
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say(t().pngSaved);
  },
  deeper() {
    const s = state.session;
    if (!s || s.mode === "deep") return;
    const answers = s.responses.map((r) => ({ id: r.item.id, answer: r.answer }));
    actions.start(s.mode === "fast" ? "medium" : "deep", { startedAt: state.startedAt, answers });
  },
  lang(l) {
    state.lang = l === "uk" || l === "en" ? l : state.lang === "en" ? "uk" : "en";
    localStorage.setItem(LANG_KEY, state.lang);
    render();
  },
  help() {
    state.help = !state.help;
    renderOverlay();
  },
  top: () => window.scrollTo({ top: 0 }),
  bottom: () => window.scrollTo({ top: document.body.scrollHeight }),
  down: () => window.scrollBy({ top: 64 }),
  up: () => window.scrollBy({ top: -64 }),
  pageDown: () => window.scrollBy({ top: window.innerHeight * 0.5 }),
  pageUp: () => window.scrollBy({ top: -window.innerHeight * 0.5 }),
};

function go(view) {
  state.view = view;
  render();
  window.scrollTo({ top: 0 });
}

// ---------- command line ----------
const COMMANDS = {
  q: "home", quit: "home", home: "home", e: "home", last: "last", o: "last",
  fast: "fast", medium: "medium", deep: "deep",
  w: "write", write: "write", png: "png", p: "png",
  y: "yank", yank: "yank", share: "yank",
  u: "undo", undo: "undo",
  h: "help", help: "help",
  deeper: "deeper", resume: "resume",
};
function runCommand(line) {
  const [cmd, arg] = line.trim().replace(/^:/, "").split(/\s+/);
  if (!cmd) return;
  if (cmd === "lang") return actions.lang(arg);
  if (cmd === "set" && arg?.startsWith("lang=")) return actions.lang(arg.slice(5));
  if (cmd === "en" || cmd === "uk") return actions.lang(cmd);
  const a = COMMANDS[cmd];
  if (a) return actions[a]();
  say(fmt(t().cmdUnknown, { cmd }), true);
}

// ---------- keymaps (for hints + help) ----------
// [keys, label key in ui.k, views]
const KEYMAP = [
  ["f m d", "start", ["home"]],
  ["j k", "move", ["home", "quiz"]],
  ["⏎", "select", ["home", "quiz"]],
  ["r", "resume", ["home"]],
  ["o", "last", ["home"]],
  ["x", "discard", ["home"]],
  ["1-5", "answer", ["quiz"]],
  ["s", "skip", ["quiz"]],
  ["u", "undo", ["quiz"]],
  ["q", "quit", ["quiz", "result", "shared"]],
  ["p", "png", ["result", "shared"]],
  ["y", "yank", ["result"]],
  ["w", "write", ["result"]],
  ["D", "deeper", ["result"]],
  ["n", "new", ["result", "shared"]],
  ["j k", "scroll", ["result", "shared"]],
  ["gg G", "topBottom", ["result", "shared"]],
  ["L", "lang", ["*"]],
  [":", "cmd", ["*"]],
  ["?", "help", ["*"]],
];
const keysFor = (view) => KEYMAP.filter(([, , v]) => v.includes(view) || v.includes("*"));

let pendingG = 0;
document.addEventListener("keydown", (e) => {
  if (state.cmd !== null || e.metaKey || e.altKey) return;
  if (e.ctrlKey && !["d", "u"].includes(e.key)) return;
  const k = e.key;
  const v = state.view;

  if (state.help) {
    if (k === "Escape" || k === "?" || k === "q") actions.help();
    return e.preventDefault();
  }
  if (k === ":") {
    e.preventDefault();
    return openCmd();
  }
  if (k === "?") return actions.help();
  if (k === "L") return actions.lang();

  if (v === "home") {
    const modes = Object.keys(MODES);
    if (k === "j" || k === "ArrowDown") return e.preventDefault(), moveCursor(1, modes.length);
    if (k === "k" || k === "ArrowUp") return e.preventDefault(), moveCursor(-1, modes.length);
    if (k === "Enter") return actions.newTest(modes[state.cursor]);
    const m = modes.find((x) => MODE_KEYS[x] === k);
    if (m) return actions.newTest(m);
    if (k === "r") return actions.resume();
    if (k === "o") return actions.last();
    if (k === "x") return actions.discard();
  } else if (v === "quiz") {
    if (/^[1-5]$/.test(k)) return actions.answer(Number(k) - 1);
    if (k === "j" || k === "ArrowDown") return e.preventDefault(), moveCursor(1, 5);
    if (k === "k" || k === "ArrowUp") return e.preventDefault(), moveCursor(-1, 5);
    if (k === "Enter" || k === "l") return actions.answer(state.cursor);
    if (k === "s") return actions.skip();
    if (k === "u" || k === "h" || k === "Backspace") return e.preventDefault(), actions.undo();
    if (k === "q") return actions.home();
  } else {
    if (k === "j" || k === "ArrowDown") return e.preventDefault(), actions.down();
    if (k === "k" || k === "ArrowUp") return e.preventDefault(), actions.up();
    if (e.ctrlKey && k === "d") return e.preventDefault(), actions.pageDown();
    if (e.ctrlKey && k === "u") return e.preventDefault(), actions.pageUp();
    if (k === "G") return actions.bottom();
    if (k === "g") {
      if (Date.now() - pendingG < 500) {
        pendingG = 0;
        return actions.top();
      }
      pendingG = Date.now();
      return;
    }
    if (k === "q" || k === "n") return actions.home();
    if (k === "p") return actions.png();
    if (v === "result") {
      if (k === "y") return actions.yank();
      if (k === "w") return actions.write();
      if (k === "D") return actions.deeper();
    }
  }
});

function moveCursor(d, n) {
  state.cursor = (state.cursor + d + n) % n;
  document.querySelectorAll("[data-row]").forEach((el) => el.classList.toggle("cur", Number(el.dataset.row) === state.cursor));
}

function openCmd() {
  state.cmd = "";
  renderChrome();
  const input = $("cmdline").querySelector("input");
  input.focus();
  const close = () => {
    state.cmd = null;
    renderChrome();
  };
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") close();
    else if (e.key === "Backspace" && input.value === "") close();
    else if (e.key === "Enter") {
      const line = input.value;
      close();
      runCommand(line);
    }
  });
  input.addEventListener("blur", () => state.cmd !== null && close());
}

// ---------- views ----------
function viewHome() {
  const saved = loadProgress();
  const modes = Object.keys(MODES);
  const last =
    saved?.done
      ? panel(
          t().session,
          `<p>${esc(fmt(t().lastResult, { n: saved.answers.length, mode: t().modes[saved.mode].name }))}</p>
           <p class="row-keys">${key("o", t().k.last, "last")} ${key("x", t().k.discard, "discard")}</p>`,
        )
      : "";
  const resume =
    saved && !saved.done
      ? panel(
          t().session,
          `<p>${esc(fmt(t().resume, { n: saved.answers.length, mode: t().modes[saved.mode].name }))}</p>
           <p class="row-keys">${key("r", t().k.resume, "resume")} ${key("x", t().k.discard, "discard")}</p>`,
        )
      : "";
  return `
    <header class="title">
      <h1>${BRAND}</h1>
      <p>${esc(t().tagline)}</p>
    </header>
    ${resume}${last}
    ${panel(
      t().chooseMode,
      `<div class="list">${modes
        .map(
          (m, i) => `<button class="row ${i === state.cursor ? "cur" : ""}" data-row="${i}" data-act="${m}">
            <kbd>${MODE_KEYS[m]}</kbd><span class="c1">${esc(t().modes[m].name)}</span><span class="dim">${esc(t().modes[m].desc)}</span></button>`,
        )
        .join("")}</div>`,
    )}
    ${panel(t().aboutTitle, t().about.map((p) => `<p>${esc(p)}</p>`).join(""))}
    ${panel(
      t().sources,
      `<p class="dim">${esc(t().privacy)}</p>
       <p><a href="https://github.com/8values/8values.github.io">8values</a> · <a href="https://github.com/SapplyValues/SapplyValues.github.io">SapplyValues</a> · <a href="https://github.com/9Axes/9axes.github.io">9Axes</a> · <a href="https://github.com/LeftValues/leftvalues.github.io">LeftValues</a> <span class="dim">(MIT)</span></p>`,
    )}`;
}

function textMeter(frac, cells = 16) {
  const n = Math.round(Math.max(0, Math.min(1, frac)) * cells);
  return `<span class="meter"><span class="on">${"█".repeat(n)}</span><span class="off">${"░".repeat(cells - n)}</span></span>`;
}

function viewQuiz() {
  const s = state.session;
  // Pick a new question only after the answer count changes; re-renders
  // (language switch, help overlay) must keep the same question on screen.
  if (state.currentFor !== s || state.currentAt !== s.responses.length || !state.current) {
    state.current = s.next();
    state.currentFor = s;
    state.currentAt = s.responses.length;
  }
  if (!state.current) {
    saveProgress();
    state.view = "result";
    return viewResult();
  }
  const n = s.responses.length + 1;
  const target = s.cfg.targetSE;
  const precision = s.post.se.reduce((a, se) => a + Math.max(0, Math.min(1, (1 - se) / (1 - target))), 0) / s.post.se.length;
  return `
    <div class="quiz">
      <p class="qmeta"><span>${esc(fmt(t().question, { n, max: s.cfg.maxQuestions }))}</span>
        <span>${esc(t().precision)} ${textMeter(precision)} ${String(Math.round(precision * 100)).padStart(3)}%</span></p>
      <p class="question"><span class="prompt">❯</span> ${esc(itemText(state.current))}</p>
      <div class="list answers">
        ${t().likert
          .map(
            (label, i) => `<button class="row ${i === state.cursor ? "cur" : ""}" data-row="${i}" data-act="answer:${i}">
              <kbd>${i + 1}</kbd><span class="lk lk${i}">■</span><span>${esc(label)}</span></button>`,
          )
          .join("")}
      </div>
      <p class="row-keys">${key("s", t().k.skip, "skip")} ${key("u", t().k.undo, "undo")} ${key("q", t().k.quit, "home")}</p>
    </div>`;
}

function axisLean(i, theta) {
  const ax = t().axes[AXES[i].key];
  return leanText(leanLevel(theta), theta > 0 ? ax.pos : ax.neg);
}

/** "Centre" / "Slightly X" / "X" / "Strongly X" — words, not percentiles, which read as agreement strength. */
function leanText(level, pole) {
  return [t().centre, fmt(t().slightly, { pole }), pole, fmt(t().strongly, { pole })][level];
}

/** Text-cell bar: ─ track, ━ 90% band, ● estimate, ┼ centre. */
function textBar(r, cells) {
  const at = (p) => Math.round((p / 100) * (cells - 1));
  const pos = at(r.pct), lo = at(r.lo), hi = at(r.hi), mid = (cells - 1) / 2;
  let out = "";
  for (let i = 0; i < cells; i++) {
    if (i === pos) out += `<span class="bp">●</span>`;
    else if (i >= lo && i <= hi) out += `<span class="bb">━</span>`;
    else if (i === mid) out += `<span class="bm">┼</span>`;
    else out += `<span class="bt">─</span>`;
  }
  return out;
}

function axisTable(results) {
  const w = window.innerWidth;
  const cells = w < 640 ? 25 : w < 820 ? 61 : w < 1000 ? 21 : 31; // 640-819: stacked rows, bar spans full width
  return `<div class="axes">${results
    .map((r, i) => {
      const ax = t().axes[r.key];
      return `<div class="axrow">
        <span class="axname">${esc(ax.name)}</span>
        <span class="axneg dim">${esc(ax.neg)}</span>
        <span class="axbar" role="img" aria-label="${esc(`${ax.name}: ${axisLean(i, r.theta)}`)}">${textBar(r, cells)}</span>
        <span class="axpos dim">${esc(ax.pos)}</span>
        <span class="axval">${esc(axisLean(i, r.theta))}</span>
      </div>`;
    })
    .join("")}</div>`;
}

function figure(id) {
  const f = FIGURES[id];
  if (!f) return "";
  const L = state.lang;
  return `<figure class="quote">
      <blockquote>${esc(f.quote[L] ?? f.quote.en)}</blockquote>
      <figcaption>— ${esc(f.name[L] ?? f.name.en)} <span class="dim">(${esc(years(f.years))}) · ${esc(f.source[L] ?? f.source.en)}</span></figcaption>
    </figure>`;
}

/** Axes where the person departs from their type, as display strings. */
function variantText(fit) {
  return variantAxes(fit).map((v) => {
    const ax = t().axes[AXES[v.axis].key];
    return fmt(t().variantItem, { pole: v.delta > 0 ? ax.pos : ax.neg });
  });
}

function viewReport(post, mode, own) {
  const ranked = rankTypes(post.theta, CENTROIDS);
  const top = ranked[0];
  const tt = typeText(top.id);
  const traits = definingTraits(post.theta);
  const s = state.session;

  const traitText = traits
    .map((x) => {
      const ax = t().axes[AXES[x.axis].key];
      const pole = x.theta > 0 ? ax.pos : ax.neg;
      return `<span class="${x.theta > 0 ? "pos" : "neg"}">${esc(leanText(Math.max(2, leanLevel(x.theta)), pole))}</span>`;
    })
    .join('<span class="dim"> · </span>');

  return `
    ${own ? "" : `<p class="dim note">${esc(t().sharedHint)}</p>`}
    <section class="panel hero">
      <h2 class="ptitle">${esc(own ? t().yourType : t().sharedTitle)}</h2>
      <div class="hero-grid">
        <div>
          <p class="tname">${esc(tt.name)}</p>
          <p class="tagline">${esc(tt.tagline)}</p>
          <dl class="kv">
            <dt>${esc(t().matchLabel)}</dt><dd>${top.match}%</dd>
            <dt>${esc(t().profileLabel)}</dt><dd>${esc(t().intensity[intensity(post.theta)])}</dd>
            <dt>${esc(t().traitsLabel)}</dt><dd>${traitText || "—"}</dd>
            <dt>${esc(t().variantLabel)}</dt><dd>${esc(variantText(top).join(" · ") || t().variantNone)}</dd>
            <dt>${esc(t().modeLabel)}</dt><dd>${esc(t().modes[mode].name)}${own ? ` · ${esc(fmt(t().answered, { n: s.answeredCount }))}` : ""}</dd>
          </dl>
        </div>
        <div><div id="radar"></div>
          <p class="legend dim"><span class="lk-you">━</span> ${esc(t().you)} &nbsp; <span class="lk-type">┅</span> ${esc(fmt(t().typeAverage, { type: tt.name }))}</p></div>
      </div>
    </section>

    ${panel(
      t().aboutType,
      `<p>${esc(tt.desc)}</p>
       <p class="sub">${esc(t().coreBeliefs)}</p>
       <ul class="bul">${tt.beliefs.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
       <p class="sub">${esc(t().tension)}</p>
       <p class="tension">${esc(tt.tension)}</p>`,
    )}

    ${panel(t().kindred, `${top.figures.map(figure).join("")}<p class="dim small">${esc(t().kindredHint)}</p>`)}

    ${panel(t().detailTitle, `${axisTable(scoreAxes(post))}<p class="dim small">${esc(t().resultsHint)}</p>`)}

    ${panel(t().mapTitle, `<div id="map"></div><p class="dim small">${esc(t().mapHint)}</p>`)}

    ${panel(
      t().alsoClose,
      `<div class="list">${ranked
        .slice(1, 4)
        .map((r) => `<div class="row static"><span class="pct">${String(r.match).padStart(3)}%</span><span class="c1">${esc(typeText(r.id).name)}</span><span class="dim">${esc(typeText(r.id).tagline)}</span></div>`)
        .join("")}</div>`,
    )}

    <p class="row-keys">${
      own
        ? `${key("p", t().k.png, "png")} ${key("y", t().k.yank, "yank")} ${key("w", t().k.write, "write")} ${mode !== "deep" ? key("D", t().k.deeper, "deeper") : ""} ${key("n", t().k.new, "home")}`
        : `${key("p", t().k.png, "png")} ${key("n", t().takeTest, "home")}`
    }</p>`;
}

function mountCharts(post) {
  const ranked = rankTypes(post.theta, CENTROIDS);
  const top = ranked[0];
  const axesT = AXES.map((a) => t().axes[a.key]);
  radar($("radar"), axesT, [{ theta: post.theta, cls: "you" }, { theta: top.centroid, cls: "type" }], (i, v) => axisLean(i, v));
  typeMap($("map"), {
    points: CENTROIDS.map((c) => ({ id: c.id, name: typeText(c.id).name, caption: typeText(c.id).tagline, x: c.centroid[0], y: c.centroid[1], highlight: c.id === top.id })),
    you: { x: post.theta[0], y: post.theta[1], caption: `${axisLean(0, post.theta[0])} · ${axisLean(1, post.theta[1])}` },
    labels: new Set(ranked.slice(0, 3).map((r) => r.id)),
    xAxis: axesT[0],
    yAxis: { neg: axesT[1].neg, pos: axesT[1].pos },
    youLabel: t().you,
  });
}

const viewResult = () => viewReport(state.session.post, state.session.mode, true);

function shareCard(post, mode) {
  const ranked = rankTypes(post.theta, CENTROIDS);
  const top = ranked[0];
  const tt = typeText(top.id);
  const results = scoreAxes(post);
  const axesT = AXES.map((a) => t().axes[a.key]);
  return renderCard({
    brand: BRAND,
    eyebrow: t().yourType,
    typeName: tt.name,
    tagline: tt.tagline,
    traits: definingTraits(post.theta).map((x) => {
      const ax = axesT[x.axis];
      const pole = x.theta > 0 ? ax.pos : ax.neg;
      return { text: leanText(Math.max(2, leanLevel(x.theta)), pole), sign: Math.sign(x.theta) };
    }),
    axes: axesT.map((ax, i) => ({ name: ax.name, lean: axisLean(i, post.theta[i]) })),
    results,
    theta: post.theta,
    typeTheta: top.centroid,
    axisPos: axesT.map((a) => a.pos),
    footer: [`${t().matchLabel} ${top.match}%`, ...variantText(top), t().modes[mode].name].join(" · "),
    url: (location.host + location.pathname).replace(/\/$/, "") + "/",
  });
}

function shareHash(post, mode) {
  const enc = (xs) => xs.map((v) => Math.round(v * 100)).join(",");
  return `#r=${mode};${enc(post.theta)};${enc(post.se)}`;
}
function parseShared() {
  const m = location.hash.match(/^#r=(\w+);([-\d,]+);([-\d,]+)$/);
  if (!m) return null;
  const theta = m[2].split(",").map((v) => Number(v) / 100);
  const se = m[3].split(",").map((v) => Number(v) / 100);
  if (theta.length !== AXES.length || se.length !== AXES.length || [...theta, ...se].some((v) => !Number.isFinite(v))) return null;
  return { mode: m[1] in MODES ? m[1] : "medium", post: { theta, se } };
}

function download() {
  const s = state.session;
  const data = {
    startedAt: state.startedAt,
    savedAt: new Date().toISOString(),
    status: s.done() ? "complete" : "in-progress",
    mode: s.mode,
    lang: state.lang,
    model: { file: "site/model.json", version: model.version },
    answers: s.responses.map((r, i) => ({
      n: i + 1,
      id: r.item.id,
      text: r.item.text,
      answer: r.answer,
      answerLabel: r.answer === null ? "skip" : UI.en.likert[r.answer],
    })),
    result: s.result().map((r) => ({ axis: r.key, theta: +r.theta.toFixed(3), se: +r.se.toFixed(3), pct: +r.pct.toFixed(1) })),
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
  a.download = `pol-${s.mode}-${(state.startedAt || "").replace(/[:.]/g, "-")}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  say(t().written);
}

// ---------- chrome: tabline, statusline, command line, help ----------
function renderChrome() {
  const v = state.view;
  const tabs = [
    ["home", t().tabs.home],
    ["quiz", t().tabs.quiz],
    ["result", v === "shared" ? t().tabs.shared : t().tabs.result],
  ];
  $("tabline").innerHTML = `<button class="brand" data-act="home">${BRAND}</button>${tabs
    .map(([id, label]) => `<span class="tab ${v === id || (id === "result" && v === "shared") ? "on" : ""}">${esc(label)}</span>`)
    .join("")}<span class="fill"></span><button class="tab lang" data-act="lang" title="L">${state.lang.toUpperCase()}</button><button class="tab" data-act="help" title="?">?</button>`;

  const s = state.session;
  const pos = v === "quiz" && s ? `${s.responses.length + 1}/${s.cfg.maxQuestions}` : "";
  $("statusline").innerHTML = `
    <span class="smode m-${v}">${esc(t().modeNames[v])}</span>
    <span class="sfile">pol/${v}${s && v !== "home" ? `/${s.mode}` : ""}</span>
    <span class="fill"></span>
    <span class="sinfo">${state.lang} │ ${esc(model.version)}${pos ? ` │ ${pos}` : ""}</span>`;

  const cl = $("cmdline");
  if (state.cmd !== null) cl.innerHTML = `<span>:</span><input spellcheck="false" autocomplete="off" aria-label="command" />`;
  else if (state.msg) cl.innerHTML = `<span class="${state.msg.error ? "err" : ""}">${esc(state.msg.text)}</span>`;
  else cl.innerHTML = keysFor(v).map(([k, label]) => `<span class="hint"><kbd>${esc(k)}</kbd> ${esc(t().k[label])}</span>`).join("");
}

function renderOverlay() {
  const o = $("overlay");
  o.hidden = !state.help;
  if (!state.help) return;
  const groups = [
    ["home", t().tabs.home],
    ["quiz", t().tabs.quiz],
    ["result", t().tabs.result],
  ];
  const line = ([k, label]) => `<p><kbd>${esc(k)}</kbd> ${esc(t().k[label])}</p>`;
  o.innerHTML = `<div class="float" role="dialog" aria-label="help">
    <h2 class="ptitle">${esc(t().helpTitle)}</h2>
    <div class="helpgrid">
      ${groups.map(([v, name]) => `<div><p class="sub">${esc(name)}</p>${KEYMAP.filter(([, , vs]) => vs.includes(v)).map(line).join("")}</div>`).join("")}
      <div><p class="sub">${esc(t().global)}</p>${KEYMAP.filter(([, , vs]) => vs.includes("*")).map(line).join("")}</div>
    </div>
    <p class="sub">${esc(t().commands)}</p>
    <p class="dim">${esc(t().cmdHint)}</p>
    <p class="dim small">${esc(t().helpClose)}</p></div>`;
  o.onclick = (e) => e.target === o && actions.help();
}

function render() {
  document.documentElement.lang = t().htmlLang;
  document.title = `${BRAND} — ${t().title}`;
  if (state.view === "home") app.innerHTML = viewHome();
  else if (state.view === "quiz") app.innerHTML = viewQuiz();
  else if (state.view === "result") app.innerHTML = viewResult();
  else app.innerHTML = viewReport(state.shared.post, state.shared.mode, false);
  if (state.view === "result") mountCharts(state.session.post);
  if (state.view === "shared") mountCharts(state.shared.post);
  renderChrome();
  renderOverlay();
}

// clicks on anything with data-act
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const [a, arg] = el.dataset.act.split(":");
  if (a === "answer") return actions.answer(Number(arg));
  actions[a]?.();
});
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => ["result", "shared"].includes(state.view) && render(), 150);
});

state.shared = parseShared();
if (state.shared) state.view = "shared";
render();
