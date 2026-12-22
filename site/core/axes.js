// GENERATED from src/core/axes.ts by scripts/build-site.ts — do not edit
// The 8 axes. A positive score means leaning toward `pos`; negative means toward `neg`.
export const AXES = [
  { key: "econ", name: "Economy", neg: "Equality", pos: "Markets" },
  { key: "auth", name: "Authority", neg: "Authority", pos: "Liberty" },
  { key: "culture", name: "Culture", neg: "Tradition", pos: "Progress" },
  { key: "global", name: "Global", neg: "Nation", pos: "World" },
  { key: "ecology", name: "Ecology", neg: "Growth", pos: "Ecology" },
  { key: "religion", name: "Religion", neg: "Religious", pos: "Secular" },
  { key: "military", name: "Military", neg: "Militarist", pos: "Pacifist" },
  { key: "structure", name: "Structure", neg: "Central", pos: "Local" },
]         ;

                                                   
export const D = AXES.length;
export const AXIS_INDEX                         = Object.fromEntries(AXES.map((a, i) => [a.key, i]));

/** Likert scale: answer index 0..4. */
export const LIKERT = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"]         ;
export const K = LIKERT.length; // categories
