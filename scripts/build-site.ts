// Builds the static site in site/: compiles the core engine to browser JS and exports the model.
// Usage: node scripts/build-site.ts [--model models/latest.json]
// Output is plain static files — host site/ on GitHub Pages or any static host.
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SITE = path.join(ROOT, "site");
const i = process.argv.indexOf("--model");
const modelFile = path.resolve(ROOT, i > 0 ? process.argv[i + 1] : "models/latest.json");

// 1. core engine: strip TypeScript types, rewrite .ts imports to .js
const CORE = ["axes", "linalg", "model", "estimate", "select", "engine"];
fs.mkdirSync(path.join(SITE, "core"), { recursive: true });
for (const name of CORE) {
  const src = fs.readFileSync(path.join(ROOT, "src/core", `${name}.ts`), "utf8");
  const js = stripTypeScriptTypes(src, { mode: "strip" }).replace(/(from\s+["']\.\/[\w-]+)\.ts(["'])/g, "$1.js$2");
  fs.writeFileSync(path.join(SITE, "core", `${name}.js`), `// GENERATED from src/core/${name}.ts by scripts/build-site.ts — do not edit\n${js}`);
}

// 2. model: keep only what the browser needs, round numbers
const model = JSON.parse(fs.readFileSync(modelFile, "utf8"));
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const slim = {
  version: model.version,
  notes: model.notes,
  items: model.items.map((it: any) => ({
    id: it.id,
    text: it.text,
    a: it.a.map(r4),
    d: it.d.map(r4),
    load: it.load,
    source: it.source,
    sourceRef: it.sourceRef,
  })),
  ideologies: model.ideologies ?? [],
};
fs.writeFileSync(path.join(SITE, "model.json"), JSON.stringify(slim));

// 3. validate translations
const ui = JSON.parse(fs.readFileSync(path.join(SITE, "i18n/ui.json"), "utf8"));
const uk = JSON.parse(fs.readFileSync(path.join(SITE, "i18n/items.uk.json"), "utf8"));
const problems: string[] = [];
for (const it of slim.items) if (!uk[it.id]) problems.push(`missing uk item ${it.id}`);
for (const id of slim.ideologies) if (!ui.uk.profiles[id.name]) problems.push(`missing uk profile "${id.name}"`);
const keys = (o: any, p = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
const enKeys = new Set(keys({ ...ui.en, profiles: {} }));
for (const k of keys({ ...ui.uk, profiles: {} })) enKeys.delete(k);
for (const k of enKeys) problems.push(`missing uk ui key ${k}`);
const types = JSON.parse(fs.readFileSync(path.join(SITE, "i18n/types.json"), "utf8"));
const figuresFile = path.join(SITE, "i18n/figures.json");
const figures = fs.existsSync(figuresFile) ? JSON.parse(fs.readFileSync(figuresFile, "utf8")) : {};
const names = new Set(slim.ideologies.map((i: any) => i.name));
for (const ty of types.types) {
  for (const l of ["en", "uk"]) if (!types[l]?.[ty.id]) problems.push(`missing ${l} type text "${ty.id}"`);
  for (const m of ty.members) if (!names.has(m)) problems.push(`type ${ty.id}: unknown member "${m}"`);
  for (const f of ty.figures) if (!figures[f]) console.warn(`warning: no figure entry "${f}" (type ${ty.id})`);
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const kb = (f: string) => (fs.statSync(path.join(SITE, f)).size / 1024).toFixed(0) + " KB";
console.log(`site built: ${slim.items.length} items, ${slim.ideologies.length} profiles, model ${slim.version} (${kb("model.json")})`);
