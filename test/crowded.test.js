import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { agreement, calmestDays, calmestMonths, entryDays, entryMonths, levelOf, median, stationProfile } from "../src/attendance.js";
import { weekdayName } from "../src/dates.js";
import { fetchNextPublicHoliday, fetchSchoolHolidays } from "../src/holidays.js";
import { fetchPhotos } from "../src/photos.js";
import { ORIGIN, renderIndex, renderPage, renderSitemap } from "../src/page.js";
import { pathOf, places, slugOf, SOURCES } from "../src/places.js";

/** Une année de validations, du 1er juillet 2025 au 30 juin 2026 ; `count(mois, jour)`, 0 = janvier et lundi. */
function year(count) {
  const days = {};
  for (let time = Date.UTC(2025, 6, 1); time <= Date.UTC(2026, 5, 30); time += 86_400_000) {
    const date = new Date(time);
    days[date.toISOString().slice(0, 10)] = count(date.getUTCMonth(), (date.getUTCDay() + 6) % 7);
  }
  return days;
}

test("médiane paire, impaire et vide", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), 0);
});

test("seuils des niveaux", () => {
  assert.deepEqual([0.9, 0.91, 1.09, 1.1, 0, null].map(levelOf), ["less", "normal", "normal", "more", "closed", "unknown"]);
});

test("profil : mois et jours séparés, jour de grève ignoré", () => {
  const days = year((month, day) => (month === 0 ? 500 : 1000) * (day === 0 ? 0.5 : 1));
  days["2025-10-02"] = 3;
  const { months, days: week } = stationProfile([days]);
  assert.equal(months[0], 0.52);
  assert.ok(months.slice(1).every((ratio) => ratio === 1.04));
  assert.equal(week[0], 0.54); // la baisse de janvier ne touche pas les jours
  assert.ok(week.slice(1).every((ratio) => ratio === 1.08));
});

test("un mois est écarté si une station du site était fermée ou perturbée", () => {
  const closed = year((month) => (month === 7 ? 0 : month === 10 ? 300 : 1000));
  const { months } = stationProfile([year(() => 1000), closed]);
  assert.deepEqual(months.map((ratio, m) => (ratio === null ? m : -1)).filter((m) => m >= 0), [7, 10]);
  assert.equal(months[0], 1);
  // Mois en partie seulement couvert.
  const partial = year(() => 1000);
  for (let d = 1; d <= 10; d++) delete partial[`2026-03-${String(d).padStart(2, "0")}`];
  assert.equal(stationProfile([partial]).months[2], null);
  assert.throws(() => stationProfile([year(() => 0)]), /exploitable/);
});

test("mois calmes : dans l'ordre où ils se suivent, sans les mois incomplets", () => {
  assert.deepEqual(calmestMonths([0.4, 1, 1, 1, 1, 1, 2, 2, 1, 1, 0.5, 0.3]), [10, 11, 0]);
  assert.deepEqual(calmestMonths([0.4, 0.6, 1, 1, 1, 2, null, null, 1, 1, 0.5, null]), [10, 0, 1]);
  assert.deepEqual(calmestMonths(Array(12).fill(1)), []);
  assert.deepEqual(calmestMonths([0, 0, 0.5, 1, 1, 0.6, 1, 2, 0.7, 1, 0, 0]), [8, 2, 5]); // jamais un mois de fermeture
});

test("jours calmes : jamais le jour de fermeture", () => {
  assert.deepEqual(calmestDays([0.5, 1.2, 0.9, 1, 1.1, 1.2, 1.1], 0), [2, 3]);
  assert.deepEqual(calmestDays([0.5, 1, 1, 1, 1, 1, 1], 0), []); // aucun écart entre jours ouverts
  assert.equal(weekdayName(0), "lundi");
});

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

test("entrées réelles : médiane des années, durée des mois neutralisée, mois de fermeture à 0", () => {
  const flat = DAYS_IN_MONTH.map((n) => n * 10);
  assert.deepEqual(entryMonths([flat, flat]), Array(12).fill(1));
  const usual = flat.map((total, m) => (m === 0 ? 5 : m === 7 ? total * 2 : total));
  const odd = usual.map((total, m) => (m === 3 ? total * 9 : total)); // une année exceptionnelle
  const months = entryMonths([usual, usual, odd]);
  assert.equal(months[0], 0);
  assert.equal(months[7], 1.83); // 2 / moyenne des 11 mois ouverts
  assert.equal(months[3], months[4]);
});

test("entrées réelles : jours de fermeture à 0, mois fermés ignorés", () => {
  const entries = year((month, day) => (month === 0 ? 9999 : day === 0 ? 0 : day === 6 ? 200 : 100));
  entries["2025-07-07"] = 50; // un lundi exceptionnellement ouvert
  const days = entryDays(entries, [0, ...Array(11).fill(1)]);
  assert.equal(days[0], 0);
  assert.ok(Math.abs(days[6] / days[1] - 2) < 0.05);
  assert.deepEqual(calmestDays([0, 1, 0.5, 0.6, 1, 1, 2]), [2, 3]);
});

test("régularité : la paire d'années la plus différente compte", () => {
  const rising = DAYS_IN_MONTH.map((_, m) => m);
  assert.ok(Math.abs(agreement([rising, rising.map((v) => v * 3 + 5)]) - 1) < 1e-9);
  assert.ok(Math.abs(agreement([rising, rising, [...rising].reverse()]) + 1) < 1e-9);
});

test("attendance.json couvre chaque lieu, et le jour de fermeture y est le plus creux", () => {
  const { places: data, periods } = JSON.parse(readFileSync(new URL("../src/attendance.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(data), places.map((p) => p.name));
  assert.deepEqual(Object.keys(periods), Object.keys(SOURCES));
  for (const { name, closed, source } of places) {
    assert.ok(SOURCES[source]?.country, name);
    const { months, days } = data[name];
    assert.equal(months.length, 12);
    if (days) assert.equal(days.length, 7);
    if (closed != null) assert.equal(days.indexOf(Math.min(...days)), closed, name);
  }
});

test("pages : une adresse unique par site, liée depuis l'accueil et le sitemap", () => {
  const attendance = JSON.parse(readFileSync(new URL("../src/attendance.json", import.meta.url), "utf8"));
  assert.equal(slugOf({ name: "Sacré-Cœur (d'Été)" }), "sacre-coeur-d-ete");
  assert.equal(new Set(places.map(slugOf)).size, places.length);
  const [index, sitemap] = [renderIndex(), renderSitemap()];
  const titles = new Set();
  for (const place of places) {
    const path = pathOf(place);
    assert.match(path, /^\/sites\/[a-z0-9-]+\.html$/);
    assert.ok(index.includes(`href="${path}"`) && sitemap.includes(`<loc>${ORIGIN}${path}</loc>`), place.name);
    const { head, body } = renderPage(place, attendance);
    assert.ok(head.includes(`<link rel="canonical" href="${ORIGIN}${path}" />`));
    assert.doesNotMatch(head + body, /undefined|NaN|null|Infinity/, place.name);
    JSON.parse(head.match(/ld\+json">(.*?)<\/script>/s)[1]);
    titles.add(head.match(/<title>(.*?)<\/title>/)[1]);
  }
  assert.equal(titles.size, places.length);
});

test("photos : au-delà de 50 articles, plusieurs appels", async () => {
  const titles = Array.from({ length: 51 }, (_, i) => `T${i}`);
  const sizes = [];
  const photos = await fetchPhotos(titles, async (url) => {
    const asked = new URL(url).searchParams.get("titles").split("|");
    sizes.push(asked.length);
    return Response.json({ query: { pages: asked.map((title) => ({ title, pageimage: "a.jpg", thumbnail: { source: "a" } })) } });
  });
  assert.deepEqual(sizes, [50, 1]);
  assert.equal(photos.size, 51);
});

const schoolRow = (description, start, end, zone, population = "-") => ({
  description, population, start_date: `${start}:00:00+00:00`, end_date: `${end}:00:00+00:00`, zones: `Zone ${zone}`,
});

test("vacances : zones regroupées, dates de Paris, veille de la reprise", async () => {
  const results = [
    schoolRow("Vacances de Noël", "2026-12-18T23", "2027-01-03T23", "B"),
    schoolRow("Vacances de Noël", "2026-12-18T23", "2027-01-03T23", "A"),
    schoolRow("Vacances d'Été", "2027-01-05T22", "2027-08-31T22", "A", "Enseignants"),
    schoolRow("Début des Vacances d'Été", "2027-01-06T22", "2027-01-06T22", "A"),
    schoolRow("Vacances d'Hiver", "2027-02-05T23", "2027-02-21T23", "C"),
  ];
  const at = (today) => fetchSchoolHolidays(today, async () => Response.json({ results }));
  const winter = { name: "Vacances d'Hiver", start: "2027-02-06", end: "2027-02-21", zones: ["C"] };
  assert.deepEqual(await at("2026-12-22"), {
    current: [{ name: "Vacances de Noël", start: "2026-12-19", end: "2027-01-03", zones: ["A", "B"] }],
    next: winter,
  });
  assert.deepEqual(await at("2027-01-04"), { current: [], next: winter }); // jour de la reprise
  await assert.rejects(fetchSchoolHolidays("2026-12-22", async () => new Response("", { status: 500 })), /500/);
});

test("prochain jour férié, aujourd'hui compris", async () => {
  const at = (today) => fetchNextPublicHoliday(today, async () => Response.json({ "2027-01-01": "1er janvier", "2026-12-25": "Jour de Noël" }));
  assert.deepEqual(await at("2026-12-25"), { date: "2026-12-25", name: "Jour de Noël" });
  assert.deepEqual(await at("2026-12-26"), { date: "2027-01-01", name: "1er janvier" });
  assert.equal(await at("2028-01-01"), undefined);
});

test("photos : lien vers la fiche du fichier, articles sans image ignorés", async () => {
  const pages = [
    { title: "A", pageimage: "Été_à_A.jpg", thumbnail: { source: "https://upload.wikimedia.org/a.jpg" } },
    { title: "B" },
  ];
  const photos = await fetchPhotos(["A", "B"], async () => Response.json({ query: { pages } }));
  assert.deepEqual([...photos], [
    ["A", { src: "https://upload.wikimedia.org/a.jpg", page: "https://fr.wikipedia.org/wiki/Fichier:%C3%89t%C3%A9_%C3%A0_A.jpg" }],
  ]);
});
