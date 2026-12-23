// Génère src/attendance.json : fréquentation par mois et par jour de la semaine.
//
//   npm run attendance
//
// Sources ouvertes, sans clé (voir README). En France : validations d'Île-de-France
// Mobilités sur 12 mois ; entrées des musées de l'Isère et des sites d'Orléans, et
// nuitées d'hôtel par département (Insee) sur les 4 dernières années complètes.
// Chez les voisins : nuitées par ville (Espagne), commune (Suisse) ou province (Belgique),
// entrées des musées nationaux anglais.
// S'y ajoutent les entrées d'Océanopolis et d'Andalousie, recopiées de rapports annuels.
import { writeFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { agreement, entryDays, entryMonths, stationProfile } from "../src/attendance.js";
import { places } from "../src/places.js";

const YEARS = 4;
const MIN_AGREEMENT = 0.85; // en dessous, la saison varie trop d'une année à l'autre
// Sans doublon : plusieurs sites peuvent partager un département.
const idsOf = (source) => [...new Set(places.filter((p) => p.source === source).flatMap((p) => p.ids))];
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
  return checkedMonths(place, years);
}

function checkedMonths(place, years) {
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

// Entrées mensuelles d'Océanopolis : rapport du délégataire 2024, page 50 (Brest métropole).
// Années écartées : 2020 et 2021 (Covid), 2024 (pavillons fermés dès septembre).
const OCEANOPOLIS = {
  2019: [9052, 25316, 20346, 44657, 28821, 28731, 66207, 107051, 24249, 34020, 19530, 22433],
  2022: [0, 35632, 16949, 39875, 29888, 30834, 62464, 113494, 27990, 32096, 27205, 29382],
  2023: [125, 34055, 19221, 46506, 32110, 27822, 83017, 114013, 26315, 30413, 14028, 21278],
};
const brest = {
  start: "2019-01-01",
  end: "2023-12-31",
  profile: (place) => ({ months: checkedMonths(place, Object.values(OCEANOPOLIS)), days: null }),
};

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

// --- Pays voisins : totaux mensuels par identifiant, `totals[id][année][mois]`.

async function get(url, options) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000), ...options });
  if (!response.ok) throw new Error(`${new URL(url).hostname} : HTTP ${response.status}`);
  return response;
}

function addTotal(totals, id, year, month, value) {
  if (value != null) ((totals[id] ??= {})[year] ??= Array(12).fill(null))[month - 1] = value;
}

/** Les dernières années complètes pour tous les sites de la source, `since` au plus tôt. */
function recentYears(source, totals, since = 0) {
  const ids = idsOf(source);
  for (const id of ids) if (!totals[id]) throw new Error(`${source} : identifiant introuvable (${id})`);
  const full = (year) => ids.every((id) => totals[id][year]?.every((value) => value != null));
  const last = Math.max(...Object.keys(totals[ids[0]]).filter(full));
  const first = Math.max(since, last - YEARS + 1);
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  if (years.length < 3 || !years.every(full)) throw new Error(`${source} : années incomplètes (${first} à ${last})`);
  return {
    start: `${first}-01-01`,
    end: `${last}-12-31`,
    profile: (place) => ({ months: checkedMonths(place, years.map((year) => totals[place.ids[0]][year])), days: null }),
  };
}

/** Cellules d'un cube JSON-stat (Eurostat, Suisse) : { code par dimension, value }. */
function* cells({ id, size, dimension, value }) {
  const codes = id.map((name) => {
    const { index } = dimension[name].category;
    return Array.isArray(index) ? index : Object.keys(index).sort((a, b) => index[a] - index[b]);
  });
  const count = size.reduce((a, b) => a * b, 1);
  for (let i = 0; i < count; i++) {
    const cell = { value: value[i] };
    for (let d = id.length - 1, rest = i; d >= 0; rest = Math.floor(rest / size[d--])) cell[id[d]] = codes[d][rest % size[d]];
    yield cell;
  }
}

/** Espagne : nuitées d'hôtel par ville touristique, résidents et étrangers séparés. */
async function loadIne() {
  const since = new Date().getFullYear() - YEARS - 1;
  const series = await (await get(`https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/2078?tip=AM&date=${since}0101:`)).json();
  const parts = {};
  for (const { MetaData, Data } of series) {
    const id = MetaData.find((m) => m.T3_Variable.startsWith("PUNTOS"))?.Codigo;
    if (!idsOf("ine").includes(id) || !MetaData.some((m) => m.Nombre.startsWith("Pernoctaci"))) continue;
    for (const { Anyo, T3_Periodo, Valor } of Data) {
      if (Valor != null) (parts[`${id}|${Anyo}|${T3_Periodo.slice(1)}`] ??= []).push(Valor);
    }
  }
  const totals = {};
  for (const [key, values] of Object.entries(parts)) {
    if (values.length > 2) throw new Error(`INE : valeurs en trop (${key})`);
    const [id, year, month] = key.split("|");
    if (values.length === 2) addTotal(totals, id, year, Number(month), values[0] + values[1]);
  }
  return recentYears("ine", totals);
}

/** Suisse : nuitées d'hôtel par commune. */
async function loadBfs() {
  const table = "px-x-1003020000_101";
  const select = (code, values, filter = "item") => ({ code, selection: { filter, values } });
  const query = [
    select("Jahr", [String(YEARS + 1)], "top"),
    select("Monat", Array.from({ length: 12 }, (_, m) => String(m + 1))),
    select("Gemeinde", idsOf("bfs")),
    select("Herkunftsland", ["0"]), // tous pays
    select("Indikator", ["2"]), // nuitées
  ];
  const body = JSON.stringify({ query, response: { format: "json-stat2" } });
  const cube = await (await get(`https://www.pxweb.bfs.admin.ch/api/v1/fr/${table}/${table}.px`, { method: "POST", body })).json();
  const totals = {};
  for (const { Gemeinde, Jahr, Monat, value } of cells(cube)) addTotal(totals, Gemeinde, Jahr, Number(Monat), value);
  return recentYears("bfs", totals);
}

/** Belgique : nuitées par province, tous hébergements (les hôtels seuls ne sont pas publiés). */
async function loadEurostat() {
  const params = new URLSearchParams({ format: "JSON", unit: "NR", c_resid: "TOTAL", nace_r2: "I551-I553" });
  for (const id of idsOf("eurostat")) params.append("geo", id);
  const cube = await (await get(`https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/tour_occ_nin2m?${params}`)).json();
  const totals = {};
  for (const { geo, time, month, value } of cells(cube)) if (month !== "TOTAL") addTotal(totals, geo, time, Number(month.slice(1)), value);
  return recentYears("eurostat", totals);
}

/** Un fichier d'une archive ZIP (les tableurs ODS en sont). */
function unzip(zip, name) {
  let at = zip.readUInt32LE(zip.lastIndexOf("PK\x05\x06", undefined, "latin1") + 16); // répertoire central
  while (zip.readUInt32LE(at) === 0x02014b50) {
    const [nameSize, extraSize, commentSize] = [28, 30, 32].map((offset) => zip.readUInt16LE(at + offset));
    if (zip.toString("utf8", at + 46, at + 46 + nameSize) === name) {
      const local = zip.readUInt32LE(at + 42);
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + zip.readUInt32LE(at + 20));
      return (zip.readUInt16LE(at + 10) ? inflateRawSync(data) : data).toString("utf8");
    }
    at += 46 + nameSize + extraSize + commentSize;
  }
  throw new Error(`${name} absent de l'archive`);
}

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Angleterre : entrées mensuelles des musées nationaux, publiées chaque trimestre. */
async function loadDcms() {
  const page = await (await get("https://www.gov.uk/api/content/government/statistical-data-sets/museums-and-galleries-monthly-visits")).json();
  const file = page.details.attachments.find(({ url }) => url.endsWith(".ods"));
  const xml = unzip(Buffer.from(await (await get(file.url)).arrayBuffer()), "content.xml");
  const table = xml.split('table:name="Table_1a"')[1].split("</table:table>")[0];
  const rows = table.split("<table:table-row").slice(1).map((row) =>
    [...row.matchAll(/<table:table-cell([^>]*?)(?:\/>|>(.*?)<\/table:table-cell>)/gs)].flatMap(([, attributes, content = ""]) => {
      const repeat = Number(attributes.match(/number-columns-repeated="(\d+)"/)?.[1] ?? 1);
      return Array(Math.min(repeat, 200)).fill(content.replace(/<[^>]+>/g, "").trim());
    }),
  );
  const header = rows.findIndex(([first]) => first === "Museum Name");
  const totals = {};
  for (const row of rows.slice(header + 1)) {
    const id = row[0]?.replace(/ \[Note.*/, "");
    rows[header].forEach((title, i) => {
      const [, month, year] = title.match(/^([A-Z][a-z]+) (\d{4})/) ?? [];
      // Des lettres signalent une donnée absente (« x ») ou révisée (« [r] »).
      const value = row[i]?.match(/^[\d,]+/)?.[0].replaceAll(",", "");
      if (year && value) addTotal(totals, id, year, MONTHS_EN.indexOf(month) + 1, Number(value));
    });
  }
  return recentYears("dcms", totals, 2023); // avant, reprise après le Covid
}

// Entrées mensuelles d'Andalousie, 2022 à 2025 : « Estadística de la Red de Espacios
// Culturales de Andalucía », tableau 1 de chaque rapport annuel (publié en juin).
const ANDALOUSIE = {
  ALHAMBRA: [
    [108445, 129043, 170490, 246570, 251284, 221015, 209784, 247823, 237108, 226301, 176698, 160900],
    [150640, 167329, 206039, 264020, 269738, 245712, 224812, 251465, 250020, 214891, 192610, 175453],
    [173174, 187190, 209890, 263175, 274302, 250100, 238138, 254959, 257149, 243666, 201830, 171805],
    [177449, 182114, 212071, 263758, 273931, 250875, 236511, 250816, 256544, 242957, 202953, 177062],
  ],
  ANTEQUERA: [
    [7374, 11269, 12171, 20625, 14968, 8935, 6297, 9940, 10344, 19139, 15917, 13286],
    [9490, 13302, 17114, 21281, 15088, 9232, 5338, 8645, 10527, 17633, 16835, 15766],
    [10946, 13522, 18384, 19598, 17770, 9559, 5907, 8675, 11630, 19318, 19113, 15970],
    [11453, 15119, 15927, 23107, 18731, 8630, 6050, 9319, 11051, 20698, 17532, 12672],
  ],
  ITALICA: [
    [9994, 13146, 14434, 15383, 10948, 5195, 7159, 4576, 4498, 7100, 20065, 11339],
    [9524, 15451, 16904, 16020, 12604, 9408, 9477, 6590, 6795, 10767, 26315, 15641],
    [14675, 22344, 28702, 24609, 23742, 11814, 7021, 8601, 12729, 16119, 34352, 18172],
    [14697, 20377, 21578, 22922, 20475, 12697, 8166, 10202, 8499, 19292, 26598, 20707],
  ],
};
const andalousie = {
  start: "2022-01-01",
  end: "2025-12-31",
  profile: (place) => ({ months: checkedMonths(place, ANDALOUSIE[place.ids[0]]), days: null }),
};

const [idfm, isere, orleans, insee, ine, bfs, eurostat, dcms] = await Promise.all(
  [loadIdfm, loadIsere, loadOrleans, loadInsee, loadIne, loadBfs, loadEurostat, loadDcms].map((load) => load()),
);
const loaded = { idfm, isere, orleans, brest, insee, andalousie, ine, bfs, eurostat, dcms };
const attendance = {
  periods: Object.fromEntries(Object.entries(loaded).map(([key, { start, end }]) => [key, { start, end }])),
  places: Object.fromEntries(places.map((place) => [place.name, loaded[place.source].profile(place)])),
};
writeFileSync(new URL("../src/attendance.json", import.meta.url), `${JSON.stringify(attendance)}\n`);
for (const [key, { start, end }] of Object.entries(attendance.periods)) console.log(`${key} : du ${start} au ${end}`);
