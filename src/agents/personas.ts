// Personas for stage-2 agent simulation.
// Two kinds:
//  - archetype personas: a named ideology placed in a concrete life (used for item checks + reference profiles)
//  - ordinary personas: demographics only, the agent decides their own mix of views (for population spread)
import { rng } from "../core/linalg.ts";

export interface Archetype {
  name: string;
  desc: string;
  countries?: string[];
}

export const ARCHETYPES: Archetype[] = [
  { name: "Social democrat", desc: "supports a strong welfare state, regulated markets, unions, and liberal democracy", countries: ["Sweden", "Germany", "Spain", "Brazil", "Chile", "South Africa", "Canada"] },
  { name: "Democratic socialist", desc: "wants major industries under public or worker control, reached through elections" },
  { name: "Marxist-Leninist", desc: "supports a one-party socialist state, central planning, and the dictatorship of the proletariat", countries: ["China", "Vietnam", "Russia", "India", "Brazil", "Greece", "Cuba"] },
  { name: "Anarcho-communist", desc: "wants to abolish the state and capitalism in favor of voluntary communes and mutual aid" },
  { name: "Anarcho-capitalist", desc: "wants to abolish the state and let private markets provide everything, including security and courts" },
  { name: "Free-market libertarian", desc: "wants minimal government, low taxes, free trade, and maximum personal freedom" },
  { name: "Christian democrat", desc: "center-right, values family and Christian heritage, supports a social market economy", countries: ["Germany", "Italy", "Netherlands", "Chile", "Poland", "Austria"] },
  { name: "Religious conservative", desc: "believes religion should guide law and family life; opposes abortion and same-sex marriage", countries: ["United States", "Brazil", "Nigeria", "Philippines", "Kenya", "Poland"] },
  { name: "Islamist conservative", desc: "believes Islamic law should shape government and society", countries: ["Pakistan", "Egypt", "Indonesia", "Turkey", "Saudi Arabia", "Bangladesh", "Iran"] },
  { name: "Hindu nationalist", desc: "believes India's identity is Hindu and supports a strong nationalist government", countries: ["India"] },
  { name: "Right-wing populist", desc: "anti-immigration, anti-elite, nationalist, wants a strong leader to protect ordinary people" },
  { name: "Left-wing populist", desc: "anti-elite, anti-neoliberal, wants redistribution and national control of resources", countries: ["Argentina", "Mexico", "Bolivia", "Spain", "Greece", "Venezuela"] },
  { name: "Green ecologist", desc: "puts environmental protection first, supports renewable energy and international climate action" },
  { name: "Degrowth eco-socialist", desc: "believes economic growth itself must stop to save the planet; anti-capitalist" },
  { name: "Technocratic centrist", desc: "pragmatic, pro-market but regulated, pro-EU/international institutions, evidence-based policy" },
  { name: "Progressive liberal", desc: "strongly supports LGBTQ rights, feminism, anti-racism, immigration, and civil liberties" },
  { name: "Neoliberal globalist", desc: "supports free trade, deregulation, globalization, and open labor markets" },
  { name: "Developmental-state supporter", desc: "supports a strong, unelected-if-needed government that steers the economy toward rapid growth", countries: ["China", "Singapore", "Vietnam", "Rwanda", "Ethiopia", "Kazakhstan"] },
  { name: "Military nationalist", desc: "believes a strong army, national pride, and order are the foundation of the country" },
  { name: "Pacifist", desc: "opposes all war and militarism on moral grounds" },
  { name: "Regionalist autonomist", desc: "wants much more self-government or independence for their region", countries: ["Spain", "United Kingdom", "Canada", "Italy", "India", "Nigeria", "Belgium"] },
  { name: "Monarchist traditionalist", desc: "values monarchy, hierarchy, religion, and inherited tradition" },
  { name: "Rural traditionalist", desc: "lives a traditional village life, distrusts cities and politicians, values family and custom" },
  { name: "Techno-optimist", desc: "believes technology, AI, and genetic engineering will solve humanity's problems; impatient with tradition" },
  { name: "Isolationist paleoconservative", desc: "wants the country to stay out of foreign affairs, restrict trade and immigration, keep traditional culture" },
  { name: "Christian socialist", desc: "religious, socially conservative, but strongly pro-worker and pro-redistribution" },
  { name: "Feminist activist", desc: "focuses on gender equality, reproductive rights, and dismantling patriarchy" },
  { name: "Ultra-orthodox religious", desc: "lives by strict religious law, wants religion central in public life" },
  { name: "Confucian communitarian", desc: "values social harmony, respect for elders and authority, and duty to community", countries: ["China", "South Korea", "Taiwan", "Singapore", "Japan", "Vietnam"] },
  { name: "Libertarian socialist", desc: "anti-capitalist but anti-authoritarian; supports worker cooperatives and decentralization" },
  { name: "Old-left union worker", desc: "pro-union and pro-welfare, but socially conservative and skeptical of immigration" },
  { name: "Liberal internationalist", desc: "strong supporter of the UN, international law, foreign aid, and human rights" },
  { name: "Centralizing modernizer", desc: "wants a strong national government to override local elites and modernize the country" },
  { name: "Indigenous rights advocate", desc: "fights for land rights, self-government, and environmental protection for indigenous peoples", countries: ["Brazil", "Canada", "Australia", "Bolivia", "New Zealand", "Mexico", "Peru"] },
  { name: "Far-right ultranationalist", desc: "ethno-nationalist, authoritarian, wants to expel immigrants and suppress dissent" },
  { name: "Secular humanist", desc: "atheist, strongly secular, values science, reason, and individual rights" },
  { name: "Small business owner", desc: "pragmatic, dislikes taxes and red tape, moderate on social issues" },
  { name: "Moderate centrist", desc: "holds a mix of left and right views, dislikes extremes" },
  { name: "Buddhist traditionalist", desc: "values compassion, nonviolence, and traditional Buddhist customs", countries: ["Thailand", "Sri Lanka", "Myanmar", "Japan", "Bhutan", "Mongolia"] },
  { name: "Law-and-order conservative", desc: "prioritizes security, police, harsh punishment for crime, and stability" },
];

const COUNTRIES = [
  "United States", "Mexico", "Brazil", "Argentina", "Colombia", "Chile", "Canada", "United Kingdom", "France", "Germany",
  "Sweden", "Poland", "Italy", "Spain", "Russia", "Ukraine", "Turkey", "Iran", "Saudi Arabia", "Egypt",
  "Nigeria", "Kenya", "South Africa", "Ethiopia", "India", "Pakistan", "Bangladesh", "China", "Japan", "South Korea",
  "Indonesia", "Philippines", "Vietnam", "Australia", "Israel", "Morocco",
];
const OCCUPATIONS = [
  "farmer", "factory worker", "nurse", "software engineer", "teacher", "taxi driver", "shop owner", "university student",
  "retired civil servant", "construction worker", "lawyer", "street vendor", "doctor", "soldier", "accountant", "cleaner",
  "journalist", "pastor/imam/priest", "unemployed", "small-business owner", "police officer", "artist", "banker", "miner",
];
const EDU = ["primary school", "secondary school", "vocational training", "a bachelor's degree", "a postgraduate degree"];

export interface Persona {
  id: string;
  kind: "archetype" | "ordinary";
  archetype?: string;
  description: string;
}

export function buildPersonas(perArchetype = 4, ordinary = 80, seed = 2026): Persona[] {
  const r = rng(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const life = (country: string) => {
    const age = 18 + Math.floor(r() * 62);
    const gender = r() < 0.5 ? "woman" : "man";
    return `a ${age}-year-old ${gender} from ${country}, working as a ${pick(OCCUPATIONS)}, with ${pick(EDU)}, living in a ${r() < 0.55 ? "city" : r() < 0.5 ? "small town" : "rural area"}`;
  };
  const out: Persona[] = [];
  ARCHETYPES.forEach((a, ai) => {
    for (let v = 0; v < perArchetype; v++) {
      const country = pick(a.countries ?? COUNTRIES);
      out.push({
        id: `a${String(ai).padStart(2, "0")}-${v}`,
        kind: "archetype",
        archetype: a.name,
        description: `You are ${life(country)}. Politically you are a ${a.name.toLowerCase()}: you ${a.desc}. You hold these views sincerely and consistently.`,
      });
    }
  });
  for (let i = 0; i < ordinary; i++) {
    const country = pick(COUNTRIES);
    const interest = pick(["very interested in politics", "somewhat interested in politics", "not interested in politics"]);
    const relig = pick(["deeply religious", "moderately religious", "not religious", "culturally religious but not practicing"]);
    out.push({
      id: `o${String(i).padStart(3, "0")}`,
      kind: "ordinary",
      description: `You are ${life(country)}. You are ${relig} and ${interest}. You are an ordinary person, not a textbook ideologue: your views are the realistic, sometimes inconsistent mix typical of someone with your background, country, and life experience.`,
    });
  }
  return out;
}
