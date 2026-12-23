// Pages HTML par site, générées au build (vite.config.js) pour les moteurs de recherche.
import { calmestDays, calmestMonths, LEVELS, levelOf } from "./attendance.js";
import { describeRatio } from "./chart.js";
import { formatMonthYear, monthName, weekdayName } from "./dates.js";
import { pathOf, places, slugOf, SOURCES } from "./places.js";

export const ORIGIN = "https://isitcrowded.sitedemalade.com";
const list = new Intl.ListFormat("fr-FR");
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ENTITIES[c]);
const link = (place) => `<a href="${pathOf(place)}">${esc(place.name)}</a>`;
const countryOf = (place) => SOURCES[place.source].country;

/** « Les mois les plus calmes : … Le plus chargé : … » */
function summary(months) {
  const calm = calmestMonths(months);
  const busiest = months.indexOf(Math.max(...months));
  // Sans tous les mois, le plus chargé n'est que celui des mois mesurés.
  const among = months.includes(null) ? " parmi les mois mesurés" : "";
  return [
    calm.length ? `Les mois les plus calmes : ${list.format(calm.map((m) => monthName(m)))}.` : "Peu d'écart d'un mois à l'autre.",
    `Le plus chargé${among} : ${monthName(busiest)}, ${describeRatio(months[busiest])}.`,
  ].join(" ");
}

function table(caption, ratios, calm, name, closed) {
  const max = Math.max(...ratios);
  const rows = ratios.map((ratio, i) => {
    const value = i === closed ? 0 : ratio;
    const level = levelOf(value);
    const bar = value ? `<span class="bar${calm.includes(i) ? " calm" : ""}" style="width:${Math.round((value / max) * 100)}%"></span>` : "";
    const text = i === closed ? "fermé" : describeRatio(value);
    return `<tr><th scope="row">${name(i)}</th><td class="gauge">${bar}</td><td>${text}</td><td><span class="badge ${level}" title="${LEVELS[level].label}">${LEVELS[level].icon}</span></td></tr>`;
  });
  return `<table><caption>${caption}</caption><tbody>${rows.join("")}</tbody></table>`;
}

/** Les sites les plus proches à vol d'oiseau. */
function nearest(place, count) {
  const rad = Math.PI / 180;
  const distance = ({ lat, lon }) => {
    const h = Math.sin(((lat - place.lat) * rad) / 2) ** 2
      + Math.cos(lat * rad) * Math.cos(place.lat * rad) * Math.sin(((lon - place.lon) * rad) / 2) ** 2;
    return 12_742 * Math.asin(Math.sqrt(h));
  };
  return places
    .filter((p) => p !== place)
    .map((p) => ({ place: p, km: distance(p) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, count);
}

/** @returns {{ head: string, body: string }} à insérer dans site.html */
export function renderPage(place, attendance) {
  const { months, days } = attendance.places[place.name];
  const { method, name: sourceName, url: sourceUrl } = SOURCES[place.source];
  const { start, end } = attendance.periods[place.source];
  const url = ORIGIN + pathOf(place);
  const heading = `${place.name} : quand y aller au calme ?`;
  const text = summary(months);
  const description = `${text} Affluence mois par mois.`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": url,
        url,
        name: heading,
        description,
        inLanguage: "fr",
        isPartOf: { "@type": "WebSite", name: "Crowded", url: `${ORIGIN}/` },
        about: {
          "@type": "TouristAttraction",
          name: place.name,
          geo: { "@type": "GeoCoordinates", latitude: place.lat, longitude: place.lon },
          ...(place.article && { sameAs: `https://fr.wikipedia.org/wiki/${encodeURIComponent(place.article.replaceAll(" ", "_"))}` }),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Crowded", item: `${ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: place.name, item: url },
        ],
      },
    ],
  };
  const head = `<title>${esc(heading)} – Crowded</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="Crowded" />
    <meta property="og:locale" content="fr_FR" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${esc(heading)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:image" content="${ORIGIN}/og.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${JSON.stringify(jsonLd).replaceAll("<", "\\u003c")}</script>`;

  const calmDays = days ? calmestDays(days, place.closed) : [];
  const closing = place.closed == null ? "" : ` Fermé le ${weekdayName(place.closed)}.`;
  const twins = places.filter((p) => p !== place && p.source === place.source && String(p.ids) === String(place.ids));
  const body = [
    `<nav aria-label="Fil d'Ariane"><a href="/">Crowded</a> › ${countryOf(place)} › ${esc(place.name)}</nav>`,
    `<h1>${esc(heading)}</h1>`,
    `<p class="level">${text}${closing}</p>`,
    `<p class="note">${method}. Profil des années passées, pas du temps réel. Vérifiez les dates d'ouverture.</p>`,
    `<figure class="photo"${place.article ? ` data-article="${esc(place.article)}"` : ""} data-name="${esc(place.name)}" hidden></figure>`,
    `<p><a href="/#${slugOf(place)}">Voir sur la carte</a></p>`,
    `<h2>Quel mois choisir ?</h2>`,
    table("Écart avec la moyenne du site, par mois", months, calmestMonths(months), (m) => monthName(m)),
    ...(days
      ? [
          `<h2>Quel jour choisir ?</h2>`,
          `<p>${calmDays.length ? `Les jours les plus calmes : ${list.format(calmDays.map((d) => weekdayName(d)))}.` : "Peu d'écart d'un jour à l'autre."}${closing}</p>`,
          table("Écart avec la moyenne du site, par jour", days, calmDays, (d) => weekdayName(d), place.closed),
        ]
      : []),
    ...(place.tips
      ? [`<h2>Conseils</h2>`, `<ul>${place.tips.map((t) => `<li>${esc(t.text)} <a href="${esc(t.url)}" rel="noopener">Source</a></li>`).join("")}</ul>`]
      : []),
    `<h2>D'où viennent ces chiffres ?</h2>`,
    `<p>${method}. Données de ${formatMonthYear(start)} à ${formatMonthYear(end)}. Source : <a href="${esc(sourceUrl)}" rel="noopener">${esc(sourceName)}</a>. Ce sont des écarts à la moyenne du site, pas des nombres de visiteurs.</p>`,
    ...(twins.length ? [`<p>Même zone, donc même courbe : ${list.format(twins.map(link))}.</p>`] : []),
    `<h2>Sites les plus proches</h2>`,
    `<ul>${nearest(place, 6).map(({ place: p, km }) => `<li>${link(p)} (${Math.max(1, Math.round(km))} km)</li>`).join("")}</ul>`,
  ].join("\n      ");
  return { head, body };
}

/** Liens vers toutes les pages, par pays : les moteurs les suivent depuis l'accueil. */
export function renderIndex() {
  const groups = [...new Set(places.map(countryOf))].map((country) => {
    const items = places.filter((p) => countryOf(p) === country).map((p) => `<li>${link(p)}</li>`);
    return `<h3>${country}</h3><ul>${items.join("")}</ul>`;
  });
  return `<details id="all"><summary>Toutes les fiches par pays</summary>${groups.join("")}</details>`;
}

export function renderSitemap() {
  const urls = ["/", ...places.map(pathOf)].map((path) => `  <url><loc>${ORIGIN}${path}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}
