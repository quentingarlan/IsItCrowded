import assert from "node:assert/strict";
import { test } from "node:test";
import { analyze, levelOf, median } from "../src/stats.js";
import { combine, fetchAllLanguages, fetchPageviews } from "../src/wikipedia.js";

const busy = (status) => new Response("", { status, headers: { "retry-after": "0" } });

const DAYS = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 8).padStart(2, "0")}`); // 8 -> 21
const language = (lang, perDay, days = DAYS) => ({
  lang, title: lang, views: Object.fromEntries(days.map((d) => [d, perDay])), published: new Set(days),
});
const year = (perWeek) => Array(52).fill(perWeek);
const END = "2026-12-20";

test("médiane paire et impaire", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test("la basse saison ressort par rapport à l'année", () => {
  const weeks = [...Array(12).fill(280), ...Array(40).fill(700)];
  const stats = analyze([language("fr", 40)], { fr: weeks }, END);
  assert.equal(stats.ratio, 0.4);
  assert.equal(stats.level, "muchLess");
  assert.equal(stats.end, "2026-12-21");
  assert.equal(stats.start, "2026-12-15");
});

test("le français pèse trois fois plus", () => {
  // Même volume habituel ; le français double, l'anglais est stable.
  const stats = analyze([language("fr", 200), language("en", 100)], { fr: year(700), en: year(700) }, END);
  assert.equal(stats.ratio, (3 * 1400 + 700) / (3 * 700 + 700));
  assert.deepEqual(stats.byLanguage.map((l) => l.views), [1400, 700]); // vues réelles affichées
});

test("s'arrête au dernier jour publié dans toutes les langues", () => {
  const stats = analyze([language("fr", 100), language("en", 100, DAYS.slice(0, -1))], { fr: year(700), en: year(700) }, END);
  assert.equal(stats.end, "2026-12-20");
  assert.equal(stats.ratio, 1);
});

test("une langue sans référence ou sans vues récentes est ignorée des deux côtés", () => {
  const stats = analyze([language("fr", 100), language("en", 999)], { fr: year(700), en: null, de: year(5000) }, END);
  assert.equal(stats.ratio, 1);
  assert.equal(analyze([language("fr", 100)], undefined, END), null);
  assert.equal(analyze([], { fr: year(700) }, END), null);
  assert.equal(analyze([language("fr", 100)], { fr: year(0) }, END), null);
});

test("la courbe finit par les 7 derniers jours, sans chevauchement", () => {
  const { series } = analyze([language("fr", 50)], { fr: year(700) }, END);
  assert.deepEqual(series.slice(-2), [{ date: "2026-12-13", ratio: 1 }, { date: "2026-12-21", ratio: 0.5 }]);
});

test("seuils et bruit des petits volumes", () => {
  assert.equal(levelOf(2000, 1000), "muchMore");
  assert.equal(levelOf(1250, 1000), "more");
  assert.equal(levelOf(1100, 1000), "normal");
  assert.equal(levelOf(800, 1000), "less");
  assert.equal(levelOf(500, 1000), "muchLess");
  assert.equal(levelOf(14, 10), "normal");
});

test("suit la pagination et signale les erreurs", async () => {
  const pages = [
    { query: { pages: [{ title: "A", pageviews: { d: 1 } }, { title: "B" }] }, continue: { pvipcontinue: "B" } },
    { query: { pages: [{ title: "A" }, { title: "B", pageviews: { d: 2 } }] } },
  ];
  const urls = [];
  const result = await fetchPageviews("fr", ["A", "B"], async (url) => {
    urls.push(url);
    return { ok: true, json: async () => pages[urls.length - 1] };
  });
  assert.deepEqual([...result], [["A", { d: 1 }], ["B", { d: 2 }]]);
  assert.match(urls[1], /pvipcontinue=B/);
  await assert.rejects(fetchPageviews("fr", ["A"], async () => busy(429)), /429/);
});

test("repère les jours publiés à l'échelle de la langue", () => {
  const source = (lang, titles, views) => ({ lang, titles: new Map(titles), views: new Map(views) });
  const result = combine(["A", "B"], [
    source("fr", [["A", "A"], ["B", "B"]], [["A", { d1: 1, d2: 1 }], ["B", { d1: 1, d2: 1 }]]),
    // d2 : aucune vue pour A, mais publié puisque C en a.
    source("en", [["A", "A en"], ["C", "C en"]], [["A en", { d1: 5, d2: null, d3: null }], ["C en", { d2: 3, d3: null }]]),
  ]);
  assert.deepEqual(result.get("A").map((l) => l.title), ["A", "A en"]);
  assert.deepEqual([...result.get("A")[1].published].sort(), ["d1", "d2"]);
  assert.deepEqual(result.get("B").map((l) => l.lang), ["fr"]);
});

test("une langue secondaire en panne est écartée, le français est requis", async () => {
  const fake = (broken) => async (url) => {
    const { hostname, searchParams } = new URL(url);
    if (hostname.startsWith(broken)) return busy(503);
    const title = searchParams.get("titles");
    const page = searchParams.get("prop") === "langlinks"
      ? { title, langlinks: [{ title: `${title} ${searchParams.get("lllang")}` }] }
      : { title, pageviews: { d1: 10 } };
    return { ok: true, json: async () => ({ query: { pages: [page] } }) };
  };
  const { places, failed } = await fetchAllLanguages(["A"], fake("de"));
  assert.deepEqual(failed, ["de"]);
  assert.deepEqual(places.get("A").map((l) => l.lang), ["fr", "en", "es", "it", "nl"]);
  await assert.rejects(fetchAllLanguages(["A"], fake("fr")), /503/);
});

test("réessaie après un 429 et limite les appels simultanés", async () => {
  let calls = 0;
  let current = 0;
  let peak = 0;
  const { failed } = await fetchAllLanguages(["A"], async (url) => {
    peak = Math.max(peak, ++current);
    await new Promise((resolve) => setTimeout(resolve, 2));
    current--;
    if (++calls === 1) return busy(429);
    const lang = new URL(url).searchParams.get("lllang");
    const page = lang ? { title: "A", langlinks: [{ title: "A" }] } : { title: "A", pageviews: { d1: 1 } };
    return Response.json({ query: { pages: [page] } });
  });
  assert.deepEqual(failed, []);
  assert.equal(calls, 12); // 1 fr + 5 traductions + 5 langues + 1 nouvel essai
  assert.equal(peak, 3);
});
