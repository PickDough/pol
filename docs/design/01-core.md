# Design: test core (draft)

Status: draft, 2026-12-22. Decisions so far: global audience, 8 axes, adaptive questioning.

## 1. Model: the test is a small neural network

The test is a one-layer network with constrained weights. Psychometrics calls this
**Multidimensional Item Response Theory (MIRT)**.

- **Person:** `θ ∈ R^8`, one value per axis. This is the hidden layer, i.e. the result.
- **Question `i`:** loading vector `a_i ∈ R^8` (the weights) and thresholds `b_i1..b_i4` (the biases).
- **Answer model** (graded response, 5-point Likert):
  `P(answer ≥ k | θ) = sigmoid(a_i · θ − b_ik)`
- **Constraint:** each `a_i` is sparse. A question loads on 1–2 axes chosen by the author, and the sign is fixed by its wording.
  The constraint keeps every axis meaning what its name says. Without it, training finds axes that fit the data but are hard to interpret (see IRT-M, Research §2.3).

Training means fitting `a` and `b` to response data by gradient descent. This is the standard way to fit MIRT.

### Why not a deep network
1. The axes stop being interpretable. A user would see "you are 0.7 on latent dimension 3."
2. It needs far more data than any calibration sample will provide.
3. A deep network trained on LLM agents would learn the agents' stereotypes. It would get very good at recognizing a caricature.

## 2. Adaptive engine (computerized adaptive testing)

Each step:
1. **Update:** recompute the posterior over `θ` (a Gaussian approximation: mean plus 8×8 covariance) from all answers so far.
2. **Select:** score every unanswered question by expected information gain, i.e. how much it would shrink the posterior, and ask the best one.
3. **Stop:** end when every axis's standard error is below a target, or at a maximum question count.

Selection must also handle:
- **Content balancing:** a minimum number of questions per axis.
- **Exposure control:** add randomness among the top-N questions so the test isn't always identical.

**"Different weights based on previous answers":** each question's weights stay fixed. Two things adapt:
- **Which question comes next.** It targets where you currently look uncertain.
- **How far each answer moves your estimate.** Answers early in the test, or on an axis you're unsure about, shift the estimate more.

Interaction effects (an answer to Q3 changes what Q7 means) are out of scope for v1. Estimating them reliably needs a lot of data.

## 3. Output
- 8 axis scores, each with an uncertainty band.
- Nearest ideology labels by distance in `θ` space. Labels are hand-placed until real data exists.
- Optional: a "salience" step that asks how much each axis matters to you. It affects only label matching, not the scores.

## 4. Training / validation pipeline

| Stage | Data | Purpose | Cost |
|---|---|---|---|
| 1. Simulation | Random `θ` → answers generated from the model | Engine correctness: does it recover the known `θ`? How many questions are needed? | Free |
| 2. LLM personas | Cheap agents role-playing varied people | Find bad questions: ambiguous, loading the wrong way, culture-bound | ~$ per 1k runs |
| 3. Humans | Paid panel (e.g. Prolific), multi-country | Final calibration of `a` and `b`; real population norms | ~$1–3 per respondent |

LLM agents are a debugging tool, not ground truth. LLMs show a measured left lean and flatten personas into stereotypes. Calibrating only on them would build that bias into the weights.

## 5. Proposed 8 axes (to confirm)

| # | Axis | Pole A ↔ Pole B |
|---|---|---|
| 1 | Economic | Collective / redistributive ↔ Market / private |
| 2 | Authority | Strong state power ↔ Individual liberty |
| 3 | Culture | Traditional ↔ Progressive |
| 4 | Global | National sovereignty ↔ International integration |
| 5 | Ecology | Growth first ↔ Environment first |
| 6 | Religion | Religious role in public life ↔ Secular |
| 7 | Military | Hawk ↔ Dove (was Militarist ↔ Pacifist) (replaced "Change": no general open-source items) |
| 8 | Structure | Centralized ↔ Decentralized / local |

Risk: axes 2 and 8, and axes 3 and 6, may correlate strongly. Stage 2 and stage 3 data will show whether they are separate in practice.

## 6. Code layout (proposal)

```
packages/core/    TypeScript, zero deps: model, posterior update, item selection, scoring
packages/items/   question bank (JSON) + schema
packages/sim/     Node scripts: stage 1 simulation, stage 2 agent runner
calibration/      Python: fit a/b from response data (PyTorch or py-irt)
```
