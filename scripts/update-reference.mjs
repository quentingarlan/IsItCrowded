// Génère src/reference.json : consultations hebdomadaires des 52 dernières
// semaines, par lieu et par langue. Sert à définir le niveau « habituel ».
//
//   npm run reference            ajoute les lieux et langues manquants
//   npm run reference -- --all   recalcule tout sur les 52 dernières semaines
//
// Wikipédia limite les scripts anonymes à environ 10 requêtes par minute, soit
// 15 à 20 minutes. Avec un contact (URL ou e-mail, transmis à Wikimedia dans le
// User-Agent), la limite est bien plus haute :
//   $env:WIKI_CONTACT = "https://mon-site.example" ; npm run reference
//
// Interrompu, le script reprend où il en était : relancer sans --all.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { places } from "../src/places.js";
import { fetchTranslations, MAIN_LANGUAGE, OTHER_LANGUAGES } from "../src/wikipedia.js";

const FILE = new URL("../src/reference.json", import.meta.url);
const WEEKS = 52;
const DAY = 86_400_000;
const contact = process.env.WIKI_CONTACT;
const headers = { "User-Agent": `crowded-map/0.1${contact ? ` (${contact})` : ""}` };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(url) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
    if (response.status !== 429 && response.status !== 503) return response;
    await sleep((Number(response.headers.get("retry-after")) || 5) * 1000 + 500);
  }
  throw new Error("Wikipédia refuse toujours les requêtes, réessayer plus tard.");
}

// Un ajout garde la période existante, pour que les semaines restent alignées.
const existing = existsSync(FILE) && !process.argv.includes("--all") ? JSON.parse(readFileSync(FILE, "utf8")) : null;
// Sinon, avant-veille : dernier jour publié de façon sûre dans toutes les langues.
const end = existing ? Date.parse(existing.end) : Math.floor(Date.now() / DAY) * DAY - 2 * DAY;
const start = end - (WEEKS * 7 - 1) * DAY;
const isoDay = (time) => new Date(time).toISOString().slice(0, 10);
const compact = (time) => isoDay(time).replaceAll("-", "");

async function weeklyViews(lang, title) {
  const article = encodeURIComponent(title.replaceAll(" ", "_"));
  const response = await get(
    `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${lang}.wikipedia/all-access/user/${article}/daily/${compact(start)}/${compact(end)}`,
  );
  if (response.status === 404) return null; // aucune consultation connue
  if (!response.ok) throw new Error(`${lang}:${title} : HTTP ${response.status}`);
  const weeks = Array(WEEKS).fill(0);
  for (const { timestamp, views } of (await response.json()).items) {
    const time = Date.UTC(timestamp.slice(0, 4), timestamp.slice(4, 6) - 1, timestamp.slice(6, 8));
    weeks[Math.floor((time - start) / (7 * DAY))] += views;
  }
  return weeks;
}

const reference = existing ?? { end: isoDay(end), views: {} };
const save = () => writeFileSync(FILE, `${JSON.stringify(reference)}\n`);

const articles = places.map((p) => p.article);
for (const lang of [MAIN_LANGUAGE, ...OTHER_LANGUAGES]) {
  const titles =
    lang === MAIN_LANGUAGE ? new Map(articles.map((a) => [a, a])) : await fetchTranslations(articles, lang, get);
  for (const [article, title] of titles) {
    const entry = (reference.views[article] ??= {});
    if (lang in entry) continue;
    entry[lang] = await weeklyViews(lang, title);
    save();
  }
  console.log(`${lang} : ${titles.size} articles`);
}
save();
console.log("src/reference.json à jour.");
