import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./style.css";
import { calmestDays, calmestMonths, LEVELS, levelOf } from "./attendance.js";
import attendance from "./attendance.json";
import { barChart, describeRatio } from "./chart.js";
import { formatDay, formatMonthYear, monthName, weekdayName } from "./dates.js";
import { fetchNextPublicHoliday, fetchSchoolHolidays, parisDay } from "./holidays.js";
import { fetchPhotos } from "./photos.js";
import { pathOf, places, slugOf, SOURCES } from "./places.js";

const listEl = document.querySelector("#places");
const monthEl = document.querySelector("#month");
const countryEl = document.querySelector("#country");
const list = new Intl.ListFormat("fr-FR");
const today = parisDay(Date.now());
let photos = new Map(); // titre français -> photo

/** Sites du pays choisi ; tous si aucun ne l'est. */
const shownPlaces = () => places.filter((p) => !countryEl.value || SOURCES[p.source].country === countryEl.value);

const map = L.map("map");
const fitMap = () => map.fitBounds(shownPlaces().map((p) => [p.lat, p.lon]), { padding: [30, 30] });
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);
const markers = L.layerGroup().addTo(map);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const badge = (key) => el("span", `badge ${key}`, LEVELS[key].icon);

function formatChange(ratio) {
  if (ratio == null) return "–";
  if (ratio === 0) return "fermé";
  const percent = Math.round((ratio - 1) * 100);
  return `${percent > 0 ? "+" : ""}${percent} %`;
}

function externalLink(text, href) {
  const link = el("a", null, text);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

function sourceNote({ source }) {
  const { name, url } = SOURCES[source];
  const { start, end } = attendance.periods[source];
  const note = el("p", "note", `Données de ${formatMonthYear(start)} à ${formatMonthYear(end)}. Source : `);
  note.append(externalLink(name, url), ". Vérifiez les dates d'ouverture.");
  return note;
}

function photoFigure({ src, page }, name) {
  const figure = el("figure", "photo");
  const image = el("img");
  image.alt = name;
  image.addEventListener("error", () => figure.remove());
  image.src = src;
  const caption = el("figcaption");
  caption.append(externalLink("Photo : auteur et licence", page));
  figure.append(image, caption);
  return figure;
}

function popup(place, month) {
  const { months, days } = attendance.places[place.name];
  const calmMonths = calmestMonths(months);
  const closing = place.closed == null ? "" : ` Fermé le ${weekdayName(place.closed)}.`;
  const root = el("div", "popup");
  const photo = photos.get(place.article);
  if (photo) root.append(photoFigure(photo, place.name));
  root.append(
    el("h2", null, place.name),
    el("p", "level", `En ${monthName(month)} : ${describeRatio(months[month])}`),
    // En tête de fiche : les sites ne se mesurent pas tous pareil.
    el("p", "note", `${SOURCES[place.source].method}.`),
    barChart({
      title: "Quel mois ?",
      advice: calmMonths.length
        ? `Les plus calmes : ${list.format(calmMonths.map((m) => monthName(m)))}.`
        : "Peu d'écart d'un mois à l'autre.",
      ratios: months,
      calm: calmMonths,
      name: monthName,
    }),
  );
  for (const { text, url } of place.tips ?? []) {
    const tip = el("p", null, `${text} `);
    tip.append(externalLink("Source", url));
    root.append(tip);
  }
  // Certaines sources ne publient que des totaux mensuels.
  if (days) {
    const calmDays = calmestDays(days, place.closed);
    const advice = calmDays.length
      ? `Les plus calmes : ${list.format(calmDays.map((d) => weekdayName(d)))}.`
      : "Peu d'écart d'un jour à l'autre.";
    root.append(barChart({ title: "Quel jour ?", advice: advice + closing, ratios: days, calm: calmDays, name: weekdayName, closed: place.closed }));
  }
  const page = el("a", null, "Fiche complète");
  page.href = pathOf(place);
  const more = el("p");
  more.append(page);
  root.append(more, sourceNote(place));
  return root;
}

/** Centre la carte sur le site et ouvre sa fiche. */
function openPlace(place) {
  // Sans animation, sinon elle annule le recentrage de la carte sur la fiche.
  map.setView([place.lat, place.lon], Math.max(map.getZoom(), 13), { animate: false });
  markers.getLayers().find((m) => m.options.place === place)?.openPopup();
}

function render() {
  const month = Number(monthEl.value);
  // Les plus calmes d'abord ; les sites fermés ou sans donnée ce mois-là à la fin.
  const rows = shownPlaces()
    .map((place) => ({ place, ratio: attendance.places[place.name].months[month] }))
    .sort((a, b) => (a.ratio || Number.MAX_VALUE) - (b.ratio || Number.MAX_VALUE));

  // Garde ouverte la fiche consultée quand on change de mois ou de pays.
  const opened = markers.getLayers().find((m) => m.isPopupOpen())?.options.place;
  markers.clearLayers();
  listEl.replaceChildren();
  rows.forEach(({ place, ratio }, rank) => {
    const key = levelOf(ratio);
    const label = LEVELS[key].label;
    const marker = L.marker([place.lat, place.lon], {
      icon: L.divIcon({ className: "", html: badge(key), iconSize: [28, 28] }),
      place,
      title: `${place.name} – ${label}`,
      alt: `${place.name} – ${label}`,
      zIndexOffset: (rows.length - rank) * 100, // même priorité que la liste
    })
      .bindPopup(() => popup(place, month), { minWidth: 250, maxHeight: Math.max(120, map.getSize().y - 70) }) // défile si la carte est petite
      .addTo(markers);
    if (place === opened) marker.openPopup();

    const button = el("button");
    button.type = "button";
    button.title = label;
    button.append(badge(key), el("span", "name", place.name), el("span", "change", formatChange(ratio)));
    button.addEventListener("click", () => openPlace(place));
    const item = el("li");
    item.append(button);
    listEl.append(item);
  });
}

/** Sans photo, la fiche reste complète. */
async function loadPhotos() {
  try {
    photos = await fetchPhotos(places.flatMap((p) => p.article ?? []));
    // Une fiche déjà ouverte reçoit sa photo.
    markers.getLayers().find((m) => m.isPopupOpen())?.closePopup().openPopup();
  } catch (error) {
    console.warn("Photos indisponibles :", error);
  }
}

/** Vacances et jours fériés ; masqué si les deux sources échouent. */
async function loadCalendar() {
  const [school, holiday] = await Promise.allSettled([fetchSchoolHolidays(today), fetchNextPublicHoliday(today)]);
  const lines = [];
  const add = (label, text) => {
    const item = el("li");
    item.append(el("strong", null, label), ` ${text}`);
    lines.push(item);
  };
  const zones = (p) => (p.zones.length === 3 ? "toutes zones" : `zone${p.zones.length > 1 ? "s" : ""} ${p.zones.join(" et ")}`);
  if (school.status === "fulfilled") {
    const { current, next } = school.value;
    for (const p of current) add("En ce moment :", `${p.name}, jusqu'au ${formatDay(p.end)} (${zones(p)})`);
    if (next) add("Prochaines vacances :", `${next.name}, dès le ${formatDay(next.start)} (${zones(next)})`);
  } else console.warn("Vacances scolaires indisponibles :", school.reason);
  if (holiday.status === "fulfilled") {
    const day = holiday.value;
    if (day) add(day.date === today ? "Férié aujourd'hui :" : "Prochain jour férié :", day.date === today ? day.name : `${day.name}, ${formatDay(day.date)}`);
  } else console.warn("Jours fériés indisponibles :", holiday.reason);
  document.querySelector("#calendar ul").replaceChildren(...lines);
  document.querySelector("#calendar").hidden = !lines.length;
}

for (let month = 0; month < 12; month++) monthEl.add(new Option(monthName(month), month));
monthEl.value = Number(today.slice(5, 7)) - 1;
monthEl.addEventListener("change", render);
countryEl.add(new Option("Tous les pays", ""));
for (const country of new Set(Object.values(SOURCES).map((s) => s.country))) countryEl.add(new Option(country));
countryEl.addEventListener("change", () => {
  map.closePopup();
  fitMap();
  render();
});
document.querySelector("#legend").replaceChildren(
  ...Object.entries(LEVELS).map(([key, { label }]) => {
    const item = el("li");
    item.append(badge(key), el("span", null, label));
    return item;
  }),
);
// Une source peut servir à plusieurs pays (Eurostat).
document.querySelector("#sources").append(
  ...[...new Map(Object.values(SOURCES).map((s) => [s.url, s.name]))].flatMap(([url, name], i) => [i ? ", " : "", externalLink(name, url)]),
);
fitMap();
render();
// « Voir sur la carte » depuis la page d'un site.
const linked = places.find((p) => slugOf(p) === location.hash.slice(1));
if (linked) openPlace(linked);
loadPhotos();
loadCalendar();
