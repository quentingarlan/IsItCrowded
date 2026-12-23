// Génère src/attendance.json : fréquentation par mois et par jour de la semaine.
//
//   npm run attendance
//
// Quatre sources ouvertes, sans clé (voir README) : validations d'Île-de-France
// Mobilités sur 12 mois ; entrées des musées de l'Isère et des sites d'Orléans, et
// nuitées d'hôtel par département (Insee) sur les 4 dernières années complètes.
import { writeFileSync } from "node:fs";
import { agreement, entryDays, entryMonths, stationProfile } from "../src/attendance.js";
import { places } from "../src/places.js";

const YEARS = 4;
const MIN_AGREEMENT = 0.85; // en dessous, la saison varie trop d'une année à l'autre
const idsOf = (source) => places.filter((p) => p.source === source).flatMap((p) => p.ids);
const listOf = (ids) => ids.map((id) => `"${id}"`).join(",");

async function exportRows(host, dataset, params) {
  const url = `https://${host}/api/explore/v2.1/catalog/datasets/${dataset}/exports/json?${new URLSearchParams(params)}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`${dataset} : HTTP ${response.status}`);
  return response.json();
}

// --- Île-de-France Mobilités : quatre trimestres, renouvelés fin février et fin août.
// Billets occasionnels, utilisés par les visiteurs. Les abonnés sont écartés.
const OCCASIONAL = ["Forfaits courts", "Autres titres", "NON DEFINI"];
const SUBSCRIBERS = /^(forfait navigo|imagine r|amethyste|contrat solidarit[eé] transport)$/i;

async function loadIdfm() {
  const stations = Object.fromEntries(idsOf("idfm").map((id) => [id, {}]));
  const quarters = await Promise.all(
    ["1er", "2eme", "3eme", "4eme"].map((quarter) =>
      exportRows("data.iledefrance-mobilites.fr", `validations-reseau-ferre-nombre-validations-par-jour-${quarter}-trimestre`, {
        select: "jour,libelle_arret,categorie_titre,nb_vald",
        where: `libelle_arret in (${listOf(Object.keys(stations))})`,
      }),
    ),
  );
  for (const { jour, libelle_arret, categorie_titre, nb_vald } of quarters.flat()) {
    if (SUBSCRIBERS.test(categorie_titre)) continue;
    // Une catégorie renommée fausserait les mois sans prévenir.
    if (!OCCASIONAL.includes(categorie_titre)) throw new Error(`Catégorie de titre inconnue : ${categorie_titre}`);
    const date = jour.slice(0, 10);
    stations[libelle_arret][date] = (stations[libelle_arret][date] ?? 0) + nb_vald;
  }
  for (const [id, days] of Object.entries(stations)) if (!Object.keys(days).length) throw new Error(`Station introuvable : ${id}`);

  const dates = Object.values(stations).flatMap(Object.keys).sort();
  const [start, end] = [dates[0], dates.at(-1)];
  // En cours de renouvellement, les trimestres pourraient ne pas se suivre.
  const span = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
  if (span < 365 || span > 366) throw new Error(`Les trimestres ne forment pas une année : du ${start} au ${end}`);
  return { start, end, profile: ({ ids }) => stationProfile(ids.map((id) => stations[id])) };
}

// --- Vraies entrées et nuitées : une médiane sur plusieurs années.
const period = (last) => ({ start: `${last - YEARS + 1}-01-01`, end: `${last}-12-31` });

function monthsOf(place, totals, last) {
  const years = Array.from({ length: YEARS }, (_, i) => totals[place.ids[0]]?.[last - i]);
  if (years.some((year) => !year)) throw new Error(`Années manquantes : ${place.name}`);
  const score = agreement(years);
  if (score < MIN_AGREEMENT) console.warn(`${place.name} : saison peu régulière (${score.toFixed(2)}), à retirer ?`);
  return entryMonths(years);
}

/** Musées départementaux de l'Isère : totaux mensuels, publiés en janvier. */
async function loadIsere() {
  const rows = await exportRows("opendata.isere.fr", "musees-departementaux-frequentation", {
    select: "id,annee,date_d_observation,nombre_de_visiteurs",
    where: `id in (${listOf(idsOf("isere"))})`,
  });
  const totals = {};
  const counts = {};
  for (const { id, annee, date_d_observation, nombre_de_visiteurs } of rows) {
    ((totals[id] ??= {})[annee] ??= Array(12).fill(0))[Number(date_d_observation.slice(5, 7)) - 1] = nombre_de_visiteurs ?? 0;
    counts[annee] = (counts[annee] ?? 0) + 1;
  }
  const last = Math.max(...Object.keys(counts).filter((year) => counts[year] === 12 * idsOf("isere").length));
  return { ...period(last), profile: (place) => ({ months: monthsOf(place, totals, last), days: null }) };
}

/** Sites d'Orléans : entrées par heure, mises à jour chaque jour. */
async function loadOrleans() {
  const last = new Date().getFullYear() - 1;
  const { start, end } = period(last);
  const rows = await exportRows("data.orleans-metropole.fr", "frequentation-par-heure", {
    where: `site in (${listOf(idsOf("orleans"))}) and horodatage >= date'${start}'`,
  });
  const paris = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });
  const daily = {};
  const totals = {};
  for (const { site, horodatage, entrees } of rows) {
    const date = paris.format(new Date(horodatage)); // AAAA-MM-JJ
    if (date < start || date > end) continue;
    const [year, month] = date.split("-").map(Number);
    ((totals[site] ??= {})[year] ??= Array(12).fill(0))[month - 1] += entrees;
    (daily[site] ??= {})[date] = (daily[site][date] ?? 0) + entrees;
  }
  const profile = (place) => {
    const months = monthsOf(place, totals, last);
    return { months, days: entryDays(daily[place.ids[0]], months) };
  };
  return { start, end, profile };
}

const INSEE_LIMIT = 10_000; // l'API tronque au-delà sans le signaler

/** Nuitées d'hôtel par département et par mois : la saison touristique autour du site. */
async function loadInsee() {
  const params = new URLSearchParams({ FREQ: "M", TOUR_MEASURE: "NIGHT_SPENT", ACTIVITY: "I551", TOUR_RESID: "_T", HOTEL_STA: "_T", UNIT_LOC_RANKING: "_T", maxResult: INSEE_LIMIT });
  for (const id of idsOf("insee")) params.append("GEO", `DEP-${id}`);
  const response = await fetch(`https://api.insee.fr/melodi/data/DS_TOUR_FREQ?${params}`, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`Insee : HTTP ${response.status}`);
  const { observations } = await response.json();
  if (observations.length >= INSEE_LIMIT) throw new Error("Insee : réponse incomplète");
  const totals = {};
  const seen = new Set();
  const counts = {};
  for (const { dimensions, measures } of observations) {
    const id = dimensions.GEO.split("-").at(-1);
    const [year, month] = dimensions.TIME_PERIOD.split("-").map(Number);
    const value = measures.OBS_VALUE_NIVEAU?.value;
    if (value == null) continue; // pas d'enquête certains mois de 2020 et 2021
    const key = `${id}|${dimensions.TIME_PERIOD}`;
    if (seen.has(key)) throw new Error(`Insee : valeur en double (${key})`);
    seen.add(key);
    ((totals[id] ??= {})[year] ??= Array(12).fill(0))[month - 1] = value;
    counts[year] = (counts[year] ?? 0) + 1;
  }
  const full = (year) => counts[year] === 12 * idsOf("insee").length;
  const last = Math.max(...Object.keys(counts).filter(full));
  for (let year = last - YEARS + 1; year <= last; year++) if (!full(year)) throw new Error(`Insee : année incomplète (${year})`);
  return { ...period(last), profile: (place) => ({ months: monthsOf(place, totals, last), days: null }) };
}

const [idfm, isere, orleans, insee] = await Promise.all([loadIdfm(), loadIsere(), loadOrleans(), loadInsee()]);
const loaded = { idfm, isere, orleans, insee };
const attendance = {
  periods: Object.fromEntries(Object.entries(loaded).map(([key, { start, end }]) => [key, { start, end }])),
  places: Object.fromEntries(places.map((place) => [place.name, loaded[place.source].profile(place)])),
};
writeFileSync(new URL("../src/attendance.json", import.meta.url), `${JSON.stringify(attendance)}\n`);
for (const [key, { start, end }] of Object.entries(attendance.periods)) console.log(`${key} : du ${start} au ${end}`);
