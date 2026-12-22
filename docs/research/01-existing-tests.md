# Research: existing political compass tests

Status: first pass (2026-12-22). Items marked **[unverified]** come from general knowledge, not from a source fetched in this pass.

## 1. The landscape

| Test | Model | Items / scale | Output | Known strengths | Known weaknesses |
|---|---|---|---|---|---|
| The Political Compass (politicalcompass.org) | 2 axes: economic L/R, social auth/lib | ~62 items, 4-point, no neutral **[unverified]** | 2D point, comparisons to public figures | Brand recognition, simple chart | Not a validated instrument; wording criticized as nudging toward lib-left; opaque scoring; disputed figure placements |
| 8values (8values.cc) | 4 axes: economic, diplomatic, civil, society | 70 items, 5-point **[unverified count]** | 4 percentage bars + closest ideology label | Open source (MIT), more dimensions | Not peer-reviewed; ideology labels are hand-picked centroids |
| SapplyValues | 3 axes (econ, auth/lib, progressive/conservative) **[unverified]** | 46 items | Compass image, shareable | Short; adds the progressive/conservative axis | Fork of 8values UI; rewordings ad hoc; "academically reviewed" claim unverified |
| 9Axes | 9 axes | ? | Percentages per axis | Granular | Long; unclear validity |
| Ideosorter | Flowchart | Branching | One ideology label | Engaging for niche ideologies | Categorical, path-dependent; no scores |
| Pew Political Typology Quiz | Cluster analysis on a 10,357-person US sample | 24 of 30 survey items, mostly binary-choice | 1 of 9 typology groups | Grounded in real population data; documented method | US-only; groups, not continuous positions |
| VAAs (Wahl-O-Mat, Smartvote, iSideWith) | Issue matching with parties/candidates | 30–75 statements, often with importance weighting | Party match %, Smartvote "spider" chart | Positions tied to real parties; academic research base | Election-specific; matching formula changes results (up to 105% shift in one party's recommendations on Smartvote) |

## 2. What the research says

1. **The Political Compass is not a validated survey instrument.** It was not built with standard social-science questionnaire methods. Results shift under small paraphrases, which shows up most clearly in LLM bias studies.
2. **Two dimensions is roughly right, with caveats.** Research on Western Europe increasingly agrees that two dimensions (economic + cultural/social) capture political conflict. But in highly partisan samples a 2D model can collapse into one blended dimension, and what each dimension means shifts across countries and over time.
3. **Item Response Theory (IRT) is the modern way to score.** It places people on latent dimensions and supports item-level diagnostics. IRT-M fixes each dimension's meaning before the analysis, so the axes stay interpretable.
4. **Empirical grounding beats hand-picked labels.** Pew builds its groups by clustering real survey data and checks that they make substantive sense. Most online tests place ideology labels by hand.
5. **Statement wording and selection drive results.** VAA research (Lefevere & Walgrave 2014) treats item selection and wording as a core validity risk.
6. **Validated academic scales exist.** Everett's 12-item Social and Economic Conservatism Scale (SECS, 2013) is one **[unverified details]**. Wilson-Patterson inventories are another **[unverified]**.

## 3. Gaps no existing test fills

1. **Validated plus engaging.** Pew is rigorous but US-only and categorical. The popular tests are engaging but unvalidated.
2. **Balanced wording.** Few tests balance each axis with items keyed in both directions or audit them for loaded language.
3. **Uncertainty shown.** None show a confidence region. They all output a single point.
4. **Salience.** Only VAAs ask how much each issue matters to you.
5. **Adaptive length.** None use computerized adaptive testing (CAT), even though IRT makes it possible.
6. **Real reference population.** No popular test shows where you sit relative to an actual sampled population.
7. **Open scoring.** 8values is open source; the Political Compass is opaque.

## 4. Open questions for the next step

1. Target audience: global or one country? This decides whether items can reference specific institutions.
2. Axis model: classic 2D, 2D + extra axes, or empirically derived?
3. Is calibrating with a real sample in scope (for example Prolific, roughly $1–3 per respondent)?

## Sources

- [The Political Compass – Wikipedia](https://en.wikipedia.org/wiki/The_Political_Compass)
- [The Flaws of the Political Compass (Stenner)](https://maxstenner.substack.com/p/the-flaws-of-the-political-compass)
- [Only a Little to the Left (arXiv 2503.16148)](https://arxiv.org/html/2503.16148v2)
- [Political Compass in LLM evaluation (arXiv 2402.16786)](https://arxiv.org/pdf/2402.16786v2.pdf)
- [arXiv 2601.06194](https://arxiv.org/html/2601.06194)
- [What Is the Best AI Political Compass Test? (Jenova)](https://www.jenova.ai/en/resources/what-is-the-best-ai-political-compass-test-in-2026)
- [Primo SapplyValues (GitHub)](https://www.github.com/m-primo/Primo-SapplyValues)
- [AlternativeTo: Political Compass alternatives](https://alternativeto.net/software/the-political-compass)
- [AlternativeTo: 9Axes](https://alternativeto.net/software/9axes)
- [Similarweb: sapplyvalues competitors](https://www.similarweb.com/website/sapplyvalues.github.io/competitors/)
- [Pew: Behind the 2021 typology](https://www.pewresearch.org/decoded/2021/11/09/behind-pew-research-centers-2021-political-typology/)
- [Pew: 2026 Appendix B, typology group creation](https://www.pewresearch.org/politics/2026/06/10/appendix-b-typology-group-creation-and-analysis/)
- [Pew: About the Political Typology](https://www.pewresearch.org/about-the-political-typology/)
- [Recommender Systems for Democracy (arXiv 2505.13329)](https://arxiv.org/html/2505.13329v1)
- [Politics and Governance VAA article](https://www.cogitatiopress.com/politicsandgovernance/article/download/11241/4860)
- [Van Camp, Lefevere, Walgrave – statements in VAAs](https://medialibrary.uantwerpen.be/oldcontent/container2608/files/Van%20Camp%2C%20Lefevere%2C%20Walgrave%20-%20The%20content%20and%20formulation%20of%20statements%20in%20VAAs.pdf)
- [Garzia & Marschall – VAA research review](https://cadmus.eui.eu/bitstream/handle/1814/25277/IJEG50301_Garzia%20&%20Marschall.pdf?sequence=2)
- [Measurement that Matches Theory: IRT-M (APSR)](https://cambridge.org/core/journals/american-political-science-review/article/measurement-that-matches-theory-theorydriven-identification-in-item-response-theory-models/395DA1DFE3DCD7B866DC053D7554A30B)
- [arXiv 2111.11979 (IRT-M)](https://arxiv.org/pdf/2111.11979v2)
- [arXiv 2503.13149](https://arxiv.org/pdf/2503.13149v1)
