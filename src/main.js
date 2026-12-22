import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./style.css";
import { places } from "./places.js";
import reference from "./reference.json";
import { formatDay, sparkline } from "./sparkline.js";
import { analyze, LEVELS } from "./stats.js";
import { fetchAllLanguages } from "./wikipedia.js";

const UNKNOWN = { label: "Données indisponibles", icon: "?" };
const statusEl = document.querySelector("#status");
const retryEl = document.querySelector("#retry");
const listEl = document.querySelector("#places");

const map = L.map("map");
map.fitBounds(places.map((p) => [p.lat, p.lon]), { padding: [30, 30] });
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | Données : Wikipédia',
}).addTo(map);
const markers = L.layerGroup().addTo(map);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const badge = (key, level) => el("span", `badge ${key}`, level.icon);

function formatChange(ratio) {
  if (ratio >= 2) return `× ${ratio.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}`;
  const percent = Math.round((ratio - 1) * 100);
  return `${percent > 0 ? "+" : ""}${percent} %`;
}

function popup(place, stats, level) {
  const root = el("div", "popup");
  root.append(el("h2", null, place.name), el("p", "level", level.label));
  if (stats) {
    root.append(
      el("p", null, `${formatChange(stats.ratio)} sur 7 jours, par rapport à une semaine habituelle de l'année`),
      sparkline(stats.series),
    );
    const links = el("p", "links");
    links.append(el("span", null, "Vues sur 7 jours :"));
    for (const { lang, title, views } of stats.byLanguage) {
      links.append(externalLink(`${lang.toUpperCase()} ${views.toLocaleString("fr-FR")}`, statsUrl(lang, title)));
    }
    root.append(links);
  }
  const article = encodeURIComponent(place.article.replaceAll(" ", "_"));
  root.append(externalLink("Voir l'article", `https://fr.wikipedia.org/wiki/${article}`));
  return root;
}

function statsUrl(lang, title) {
  // Mêmes critères que l'appli : lecteurs humains, tous appareils, 60 jours.
  const params = new URLSearchParams({
    project: `${lang}.wikipedia.org`,
    platform: "all-access",
    agent: "user",
    redirects: "0",
    range: "latest-60",
    pages: title.replaceAll(" ", "_"),
  });
  return `https://pageviews.wmcloud.org/?${params}`;
}

function externalLink(text, href) {
  const link = el("a", null, text);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

function render({ places: data, failed }) {
  const rows = places
    .map((place) => ({ place, stats: analyze(data.get(place.article), reference.views[place.article], reference.end) }))
    // Les plus calmes d'abord ; les lieux sans données à la fin.
    .sort((a, b) => (a.stats?.ratio ?? Number.MAX_VALUE) - (b.stats?.ratio ?? Number.MAX_VALUE));

  markers.clearLayers();
  listEl.replaceChildren();
  rows.forEach(({ place, stats }, rank) => {
    const key = stats?.level ?? "unknown";
    const level = LEVELS[key] ?? UNKNOWN;
    const marker = L.marker([place.lat, place.lon], {
      icon: L.divIcon({ className: "", html: badge(key, level), iconSize: [28, 28] }),
      title: `${place.name} – ${level.label}`,
      alt: `${place.name} – ${level.label}`,
      zIndexOffset: (rows.length - rank) * 100, // même priorité que la liste
    })
      .bindPopup(() => popup(place, stats, level), { minWidth: 250 })
      .addTo(markers);

    const button = el("button");
    button.type = "button";
    button.title = level.label;
    button.append(badge(key, level), el("span", "name", place.name), el("span", "change", stats ? formatChange(stats.ratio) : "–"));
    button.addEventListener("click", () => {
      map.setView([place.lat, place.lon], Math.max(map.getZoom(), 12));
      marker.openPopup();
    });
    const item = el("li");
    item.append(button);
    listEl.append(item);
  });

  const latest = rows.map((r) => r.stats).find(Boolean);
  statusEl.textContent = latest
    ? `Du ${formatDay(latest.start)} au ${formatDay(latest.end)}, comparé au reste de l'année.`
    : "Aucune donnée disponible.";
  if (failed.length) {
    statusEl.textContent += ` Langues indisponibles : ${failed.join(", ").toUpperCase()}.`;
  }
}

async function load() {
  retryEl.hidden = true;
  statusEl.textContent = "Chargement…";
  try {
    render(await fetchAllLanguages(places.map((p) => p.article)));
  } catch (error) {
    console.error(error);
    statusEl.textContent = "Impossible de charger les données Wikipédia.";
    retryEl.hidden = false;
  }
}

for (const [key, level] of Object.entries(LEVELS)) {
  const item = el("li");
  item.append(badge(key, level), el("span", null, level.label));
  document.querySelector("#legend").append(item);
}
retryEl.addEventListener("click", load);
load();
