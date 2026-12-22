// Builds the item bank + prior model (v0) from vendored open-source question files.
// Usage: node src/items/build-bank.ts
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { AXIS_INDEX, D } from "../core/axes.ts";
import { defaultSteps, type Item, type Model } from "../core/model.ts";
import { CURATION } from "./curation.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const V = (p: string) => path.join(ROOT, "vendor/sources", p);

function evalQuestions(file: string): any {
  // Source files are plain data assignments; evaluate in an empty sandbox (no require, no globals).
  const code = fs.readFileSync(file, "utf8").replace(/^\s*const\s+questions/m, "questions");
  const ctx: Record<string, unknown> = {};
  vm.runInNewContext(code, ctx, { timeout: 1000 });
  return ctx.questions;
}

const eightValues: { question: string }[] = evalQuestions(V("8values/questions.js"));
const sapply: { id: number; question: string }[] = evalQuestions(V("sapplyvalues/questions.js"));
const nineAxes: string[][][] = evalQuestions(V("9axes/questions.js"));
const lvLang = JSON.parse(fs.readFileSync(V("leftvalues/lang_en.json"), "utf8"));
const lvText: Record<string, string> = {};
(function walk(o: any) {
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === "string" && /^question_\d+$/.test(k)) lvText[k] = v;
    else if (v && typeof v === "object") walk(v);
  }
})(lvLang);

const NINE_LEVELS = [4, 3, 2, 1, -1, -2, -3, -4];

function resolve(ref: string): { text: string; source: string; intensity: number | null } {
  const [src, key] = ref.split(":");
  switch (src) {
    case "8v":
      return { text: eightValues[+key].question, source: "8values", intensity: null };
    case "sv":
      return { text: sapply.find((q) => q.id === +key)!.question, source: "SapplyValues", intensity: null };
    case "9a": {
      const [a, l, k] = key.split(".").map(Number);
      return { text: nineAxes[a][l][k], source: "9Axes", intensity: Math.abs(NINE_LEVELS[l]) };
    }
    case "lv":
      return { text: lvText[`question_${key}`], source: "LeftValues", intensity: null };
  }
  throw new Error(`bad ref ${ref}`);
}

function parseLoad(spec: string): number[] {
  const v = new Array(D).fill(0);
  for (const tok of spec.trim().split(/\s+/)) {
    const m = tok.match(/^([a-z]+)([+-][\d.]+)$/);
    if (!m || !(m[1] in AXIS_INDEX)) throw new Error(`bad load token ${tok}`);
    v[AXIS_INDEX[m[1]]] = parseFloat(m[2]);
  }
  return v;
}

const clean = (s: string) => s.replace(/''/g, '"').replace(/\s+/g, " ").trim().replace(/([^.?!])$/, "$1.");

const seen = new Set<string>();
const items: Item[] = CURATION.map(([ref, spec, reworded], idx) => {
  if (seen.has(ref)) throw new Error(`duplicate ref ${ref}`);
  seen.add(ref);
  const { text, source, intensity } = resolve(ref);
  if (!text) throw new Error(`no text for ${ref}`);
  const load = parseLoad(spec);
  // 9Axes gives an intensity level 1..4: extreme statements are harder to agree with.
  const loc = intensity === null ? 0 : 0.5 * (intensity - 2);
  return {
    id: `q${String(idx + 1).padStart(3, "0")}`,
    text: clean(reworded ?? text),
    ...(reworded ? { originalText: text } : {}),
    a: load.slice(),
    d: defaultSteps(loc),
    load,
    source,
    sourceRef: ref,
  };
});

const texts = new Set<string>();
for (const it of items) {
  const k = it.text.toLowerCase();
  if (texts.has(k)) throw new Error(`duplicate text: ${it.text}`);
  texts.add(k);
}

const model: Model = {
  version: "v0-prior",
  createdAt: new Date().toISOString(),
  notes: "Author priors only (curated loadings, 9Axes intensity as difficulty). Not trained.",
  items,
};
fs.writeFileSync(path.join(ROOT, "models/v0-prior.json"), JSON.stringify(model, null, 1));

const perAxis = Object.keys(AXIS_INDEX).map((k) => {
  const i = AXIS_INDEX[k];
  const primary = items.filter((it) => {
    const m = it.load.map(Math.abs);
    return m.indexOf(Math.max(...m)) === i;
  });
  const pos = primary.filter((it) => it.load[i] > 0).length;
  return `${k.padEnd(10)} ${String(primary.length).padStart(3)}  (+${pos} / -${primary.length - pos})`;
});
const bySource: Record<string, number> = {};
for (const it of items) bySource[it.source] = (bySource[it.source] ?? 0) + 1;
console.log(`items: ${items.length}  reworded: ${items.filter((i) => i.originalText).length}`);
console.log("by source:", bySource);
console.log("primary axis counts (keyed + / -):\n" + perAxis.join("\n"));
