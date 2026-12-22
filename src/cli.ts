// Interactive CLI: take the adaptive test and record your answers.
//
//   node src/cli.ts [fast|medium|deep] [--model models/latest.json] [--debug]
//   node src/cli.ts --rescore data/sessions/<file>.json [--model ...]   re-score a saved session with another model
//   node src/cli.ts --list                                               list saved sessions
//
// Keys during the test: 1-5 answer · s skip · b back · q quit (progress is saved)
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { LIKERT } from "./core/axes.ts";
import { type AxisResult, MODES, type Mode, nearestIdeologies, scoreAxes, Session } from "./core/engine.ts";
import { estimate } from "./core/estimate.ts";
import type { Model } from "./core/model.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const SESS_DIR = path.join(ROOT, "data/sessions");
const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const opt = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};

function loadModel(): { model: Model; file: string } {
  const candidates = [opt("model"), "models/latest.json", "models/v0-prior.json"].filter(Boolean) as string[];
  for (const c of candidates) {
    const f = path.resolve(ROOT, c);
    if (fs.existsSync(f)) return { model: JSON.parse(fs.readFileSync(f, "utf8")), file: path.relative(ROOT, f) };
  }
  throw new Error("No model found. Run: node src/items/build-bank.ts");
}

const c = {
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
};

function bar(r: AxisResult, width = 40): string {
  const pos = Math.round((r.pct / 100) * (width - 1));
  const lo = Math.round((r.lo / 100) * (width - 1));
  const hi = Math.round((r.hi / 100) * (width - 1));
  let s = "";
  for (let i = 0; i < width; i++) s += i === pos ? "●" : i >= lo && i <= hi ? "━" : "─";
  return s;
}

function printResults(results: AxisResult[], model: Model, theta: number[]) {
  console.log("\n" + c.bold("Your results") + c.dim("  (● = estimate, ━ = 90% uncertainty range)\n"));
  for (const r of results) {
    const lean = r.pct >= 50 ? `${r.pos} ${r.pct.toFixed(0)}%` : `${r.neg} ${(100 - r.pct).toFixed(0)}%`;
    console.log(
      `${r.name.padEnd(10)} ${r.neg.padStart(10)} ${bar(r)} ${r.pos.padEnd(10)} ${c.cyan(lean.padEnd(16))} ${c.dim(`±${(r.se * 1.645).toFixed(2)}σ`)}`,
    );
  }
  const near = nearestIdeologies(model, theta);
  if (near.length) console.log("\nClosest reference profiles: " + near.map((n) => `${n.name} ${c.dim(`(d=${n.dist.toFixed(2)})`)}`).join(", "));
  console.log(c.dim("\nX% = you lean further toward that pole than X% of the calibration population (currently: LLM persona agents, not humans)."));
}

function save(file: string, s: Session, modelFile: string, status: string, startedAt: string) {
  fs.mkdirSync(SESS_DIR, { recursive: true });
  const out = {
    startedAt,
    savedAt: new Date().toISOString(),
    status,
    mode: s.mode,
    model: { file: modelFile, version: s.model.version },
    answers: s.responses.map((r, i) => ({
      n: i + 1,
      id: r.item.id,
      text: r.item.text,
      answer: r.answer,
      answerLabel: r.answer === null ? "skip" : LIKERT[r.answer],
    })),
    result: s.result().map((r) => ({ axis: r.key, theta: +r.theta.toFixed(3), se: +r.se.toFixed(3), pct: +r.pct.toFixed(1) })),
  };
  fs.writeFileSync(file, JSON.stringify(out, null, 1));
}

async function runQuiz(mode: Mode) {
  const { model, file: modelFile } = loadModel();
  const s = new Session(model, mode);
  const startedAt = new Date().toISOString();
  const file = path.join(SESS_DIR, `${startedAt.replace(/[:.]/g, "-")}-${mode}.json`);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  // Line iterator (works for both TTY and piped input).
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (prompt: string): Promise<string> => {
    process.stdout.write(prompt);
    const r = await lines.next();
    return r.done ? "q" : String(r.value);
  };
  const debug = flag("debug");

  console.log(c.bold(`\nPolitical test · ${mode} mode`) + c.dim(` · model ${model.version}`));
  console.log(c.dim(`${MODES[mode].minQuestions}–${MODES[mode].maxQuestions} questions. Stops early once every axis is measured precisely enough.`));
  console.log(c.dim("Answer: 1 strongly disagree · 2 disagree · 3 neutral · 4 agree · 5 strongly agree · s skip · b back · q quit\n"));

  let q = s.next();
  while (q) {
    const n = s.responses.length + 1;
    const worst = Math.max(...s.post.se);
    const precision = Math.max(0, Math.min(100, Math.round((100 * (1 - worst)) / (1 - s.cfg.targetSE))));
    console.log(c.dim(`[${n}/${s.cfg.maxQuestions} · precision ${precision}%]`));
    console.log(c.bold(q.text));
    if (debug) console.log(c.dim(`  ${q.id} ${q.sourceRef} a=[${q.a.map((v) => v.toFixed(2)).join(",")}]`));
    const ans = (await ask(c.yellow("> "))).trim().toLowerCase();
    if (ans === "q") {
      save(file, s, modelFile, "quit", startedAt);
      console.log(`Saved partial session: ${path.relative(ROOT, file)}`);
      rl.close();
      return;
    }
    if (ans === "b") {
      const r = s.undo();
      if (r) {
        q = r.item;
        console.log(c.dim("(back)\n"));
      }
      continue;
    }
    let value: number | null;
    if (ans === "s") value = null;
    else if (/^[1-5]$/.test(ans)) value = Number(ans) - 1;
    else {
      console.log(c.dim("Type 1-5, s, b or q."));
      continue;
    }
    s.answer(q, value);
    save(file, s, modelFile, "in-progress", startedAt);
    console.log();
    q = s.next();
  }
  rl.close();
  save(file, s, modelFile, "complete", startedAt);
  printResults(s.result(), model, s.post.theta);
  console.log(`\n${s.responses.length} questions answered. Saved: ${path.relative(ROOT, file)}`);
}

function rescore(file: string) {
  const { model, file: modelFile } = loadModel();
  const sess = JSON.parse(fs.readFileSync(file, "utf8"));
  const byId = new Map(model.items.map((it) => [it.id, it]));
  const responses = sess.answers.filter((a: any) => byId.has(a.id)).map((a: any) => ({ item: byId.get(a.id)!, answer: a.answer }));
  const post = estimate(responses);
  console.log(`Re-scored ${path.basename(file)} (${responses.length} answers) with ${modelFile} [${model.version}]`);
  printResults(scoreAxes(post), model, post.theta);
}

function list() {
  if (!fs.existsSync(SESS_DIR)) return console.log("No sessions yet.");
  for (const f of fs.readdirSync(SESS_DIR).sort()) {
    const s = JSON.parse(fs.readFileSync(path.join(SESS_DIR, f), "utf8"));
    console.log(`${f}  ${s.status.padEnd(11)} ${String(s.answers.length).padStart(3)} answers  model ${s.model.version}`);
  }
}

if (flag("list")) list();
else if (opt("rescore")) rescore(path.resolve(opt("rescore")!));
else {
  const mode = (argv.find((a) => a in MODES) ?? "medium") as Mode;
  await runQuiz(mode);
}

