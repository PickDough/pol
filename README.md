# /pol/ — adaptive 8-axis political test

Live: https://pickdough.github.io/pol/

Adaptive political test: each next question is chosen from your previous answers. It uses MIRT + CAT (multidimensional item response theory + computerized adaptive testing).
Requires Node ≥ 23.6 (runs TypeScript directly). No dependencies.

## Take the test

**Web:** https://pickdough.github.io/pol/ (English / Ukrainian). Keyboard-driven: `?` shows all keys, `:` opens the command line.
Run locally: `node scripts/build-site.ts && python3 -m http.server 8080 -d site`.

**CLI:**

```sh
node src/cli.ts fast      # 16–24 questions
node src/cli.ts medium    # 32–48 questions
node src/cli.ts deep      # 64–96 questions
```
Keys: `1`–`5` answer · `s` skip · `b` back · `q` quit (saves progress).
Answers are saved after every question to `data/sessions/` (git-ignored).

```sh
node src/cli.ts --list                                    # saved sessions
node src/cli.ts --rescore data/sessions/<file>.json       # re-score with models/latest.json
node src/cli.ts fast --model models/v0-prior.json         # use the untrained model
node src/cli.ts fast --debug                              # show item ids + weights
```

## Axes
Economy (Equality ↔ Markets) · Authority (Authority ↔ Liberty) · Culture (Tradition ↔ Progress) · Global (Nation ↔ World) ·
Ecology (Growth ↔ Ecology) · Religion (Religious ↔ Secular) · Military (Militarist ↔ Pacifist) · Structure (Central ↔ Local)

## Pipeline

| Step | Command | Output |
|---|---|---|
| Build item bank from open-source tests | `node src/items/build-bank.ts` | `models/v0-prior.json` |
| Stage 1: synthetic validation | `node src/sim/run-synthetic.ts` | `data/reports/synthetic.json` |
| Stage 2: LLM persona answers (~$1.50) | `node src/agents/run-agents.ts` | `data/agents/raw/` (resumable) |
| Train on agent answers | `node src/train/train-agents.ts` | `models/latest.json`, `data/reports/agents.md` |
| Tests | `node --test "src/**/*.test.ts"` | |

## Layout
```
src/core/     model (GPCM), estimation (Newton MAP), item selection, session engine
src/items/    curation map (question → axes) + bank builder
src/train/    fitting (joint MAP, sign-constrained weights, prior shrinkage)
src/sim/      synthetic data + adaptive-test evaluation
src/agents/   personas + claude -p runner
vendor/sources/  question files + MIT licenses from 8values, SapplyValues, 9Axes, LeftValues
docs/         research + design
```

## Question sources
All 283 questions come from MIT-licensed open-source tests (licenses in `vendor/sources/*/LICENSE`).
16 were lightly reworded for a global audience; the original text is kept in each item's `originalText`.
Not used: 12axes (all rights reserved) and PolitiScales (no license).
