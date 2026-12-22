import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { D } from "./axes.ts";
import { Session } from "./engine.ts";
import { estimate } from "./estimate.ts";
import { rng } from "./linalg.ts";
import { type Model, probs, sample } from "./model.ts";

const model: Model = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../models/v0-prior.json"), "utf8"));

test("probabilities sum to 1", () => {
  const p = probs(model.items[0], new Array(D).fill(0.7));
  assert.ok(Math.abs(p.reduce((s, v) => s + v, 0) - 1) < 1e-9);
});

test("answering all items recovers a known position", () => {
  const truth = [1.5, -1, 0.5, -0.5, 1, -1.5, 0, 0.8];
  const r = rng(1);
  const post = estimate(model.items.map((item) => ({ item, answer: sample(probs(item, truth), r) })));
  post.theta.forEach((t, k) => assert.ok(Math.abs(t - truth[k]) < 0.6, `axis ${k}: ${t} vs ${truth[k]}`));
});

test("fast session stops within its limits and never repeats a question", () => {
  const s = new Session(model, "fast", { seed: 3 });
  const r = rng(2);
  for (let q = s.next(); q; q = s.next()) s.answer(q, Math.floor(r() * 5));
  assert.ok(s.responses.length >= s.cfg.minQuestions && s.responses.length <= s.cfg.maxQuestions);
  assert.equal(new Set(s.responses.map((x) => x.item.id)).size, s.responses.length);
});

test("undo removes the last answer", () => {
  const s = new Session(model, "fast", { seed: 4 });
  const q = s.next()!;
  s.answer(q, 4);
  s.undo();
  assert.equal(s.responses.length, 0);
  assert.deepEqual(s.post.theta, new Array(D).fill(0));
});
