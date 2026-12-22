const DAY = 86_400_000;

/** Poids d'une vue selon la langue de l'article (1 par défaut). */
export const WEIGHTS = { fr: 3 };
const weightOf = (lang) => WEIGHTS[lang] ?? 1;
const MAX_WEIGHT = Math.max(1, ...Object.values(WEIGHTS));

export const LEVELS = {
  muchMore: { label: "Beaucoup plus que d'habitude", icon: "▲▲" },
  more: { label: "Plus que d'habitude", icon: "▲" },
  normal: { label: "Comme d'habitude", icon: "=" },
  less: { label: "Moins que d'habitude", icon: "▼" },
  muchLess: { label: "Beaucoup moins que d'habitude", icon: "▼▼" },
};

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const isoDay = (time) => new Date(time).toISOString().slice(0, 10);
const sum = (values) => values.reduce((a, b) => a + b, 0);

/**
 * Compare les 7 derniers jours publiés à la semaine médiane de l'année.
 * @param languages [{ lang, title, views: { date: vues }, published: Set<date> }]
 * @param reference { lang: [52 totaux hebdomadaires, du plus ancien au plus récent] }
 * @param referenceEnd dernier jour couvert par la référence
 * @returns null si aucune langue n'a à la fois des vues récentes et une référence
 */
export function analyze(languages, reference, referenceEnd) {
  // Une langue ne compte que si elle est présente des deux côtés.
  const usable = languages.filter((l) => reference?.[l.lang] && l.published.size);
  if (!usable.length) return null;

  // Dernier jour publié dans toutes les langues.
  const end = usable.map((l) => [...l.published].sort().at(-1)).sort()[0];
  const days = Array.from({ length: 7 }, (_, i) => isoDay(Date.parse(end) - (6 - i) * DAY));
  const byLanguage = usable.map(({ lang, title, views }) => ({
    lang,
    title,
    // Jour publié mais vide pour cette page : aucune consultation.
    views: sum(days.map((day) => views[day] ?? 0)),
  }));
  const current = sum(byLanguage.map((l) => l.views * weightOf(l.lang)));

  const weeks = reference[usable[0].lang].map((_, i) =>
    sum(usable.map((l) => reference[l.lang][i] * weightOf(l.lang))),
  );
  const usual = median(weeks);
  if (usual === 0) return null;

  const series = weeks.map((value, i) => ({
    date: isoDay(Date.parse(referenceEnd) - (weeks.length - 1 - i) * 7 * DAY),
    ratio: value / usual,
  }));
  // Les 7 derniers jours remplacent les semaines de référence qu'ils recouvrent.
  const chart = [...series.filter((p) => p.date < days[0]), { date: end, ratio: current / usual }];
  return { start: days[0], end, byLanguage, ratio: current / usual, level: levelOf(current, usual), series: chart };
}

export function levelOf(views, usual) {
  // Sur les pages peu consultées, un petit écart relève du hasard ; pondérer
  // les vues amplifie ce hasard.
  if (Math.abs(views - usual) < 2 * Math.sqrt(MAX_WEIGHT * usual)) return "normal";
  const ratio = views / usual;
  if (ratio >= 2) return "muchMore";
  if (ratio >= 1.25) return "more";
  if (ratio <= 0.5) return "muchLess";
  if (ratio <= 0.8) return "less";
  return "normal";
}
