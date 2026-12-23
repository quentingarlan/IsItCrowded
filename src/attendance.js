/** Niveaux d'un mois ou d'un jour par rapport à la moyenne du site. */
export const LEVELS = {
  less: { label: "Plus calme", icon: "▼" },
  normal: { label: "Dans la moyenne", icon: "=" },
  more: { label: "Plus chargé", icon: "▲" },
  closed: { label: "Fermé ou presque", icon: "×" },
  unknown: { label: "Données incomplètes", icon: "?" },
};

/** Un rapport vaut 0 si le site est fermé, null si les données manquent. */
export function levelOf(ratio) {
  if (ratio == null) return "unknown";
  if (ratio === 0) return "closed";
  if (ratio <= 0.9) return "less";
  return ratio >= 1.1 ? "more" : "normal";
}

export function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const average = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const round = (value) => Math.round(value * 100) / 100;
/** Rapports à la moyenne ; les valeurs null et 0 n'y comptent pas et sont conservées. */
function toRatios(values) {
  const usual = average(values.filter(Boolean));
  return values.map((value) => value && round(value / usual));
}
const monthOf = (date) => Number(date.slice(5, 7)) - 1;
const weekdayOf = (date) => (new Date(date).getUTCDay() + 6) % 7; // 0 = lundi

const MIN_DAYS = 25; // jours avec des validations pour qu'un mois compte
const MIN_SHARE = 0.4; // sous cette part du niveau habituel, la station était en travaux

/** Mois où la station a fonctionné à peu près normalement. */
function reliableMonths(days) {
  const months = Array.from({ length: 12 }, () => []);
  for (const [date, count] of Object.entries(days)) if (count > 0) months[monthOf(date)].push(count);
  const levels = months.map(median);
  const usual = median(levels);
  return months.map((counts, m) => counts.length >= MIN_DAYS && levels[m] >= MIN_SHARE * usual);
}

/**
 * Profil d'un site à partir d'une année de validations quotidiennes.
 * Un mois est écarté (null) si l'une de ses stations était fermée ou perturbée.
 * @param stations [{ "AAAA-MM-JJ": validations }], une entrée par station
 * @returns {{ months: (number | null)[], days: number[] }} rapports à la moyenne, janvier et lundi d'abord
 */
export function stationProfile(stations) {
  const reliable = stations.map(reliableMonths);
  const total = {};
  for (const days of stations) {
    for (const [date, count] of Object.entries(days)) total[date] = (total[date] ?? 0) + count;
  }

  const byMonth = Array.from({ length: 12 }, () => []);
  for (const [date, count] of Object.entries(total)) byMonth[monthOf(date)].push(count);
  // La médiane écarte les jours de grève ou d'événement.
  const levels = byMonth.map((counts, m) => (reliable.every((r) => r[m]) ? median(counts) : null));
  if (levels.every((level) => level == null)) throw new Error("Aucun mois exploitable");

  // Chaque jour est rapporté à son mois, pour que la saison n'influe pas.
  const byDay = Array.from({ length: 7 }, () => []);
  for (const [date, count] of Object.entries(total)) {
    const level = levels[monthOf(date)];
    if (level != null) byDay[weekdayOf(date)].push(count / level);
  }
  return { months: toRatios(levels), days: toRatios(byDay.map(median)) };
}

const CLOSED_SHARE = 0.15; // sous cette part de la moyenne, le site est fermé ou presque
const OPEN_SHARE = 0.2; // un jour ouvert moins souvent est un jour de fermeture

const perDay = (totals) => totals.map((total, m) => total / new Date(Date.UTC(2026, m + 1, 0)).getUTCDate());

/**
 * Mois d'un site d'après ses vraies entrées : médiane de plusieurs années.
 * @param years [[12 totaux mensuels]], une entrée par année complète
 */
export function entryMonths(years) {
  const ratios = years.map((totals) => {
    const levels = perDay(totals);
    return levels.map((level) => level / average(levels));
  });
  const months = Array.from({ length: 12 }, (_, m) => median(ratios.map((year) => year[m])));
  return toRatios(months.map((ratio) => (ratio < CLOSED_SHARE ? 0 : ratio)));
}

/**
 * Jours de la semaine d'après les entrées quotidiennes, hors mois de fermeture.
 * @param entries { "AAAA-MM-JJ": entrées }
 * @param months résultat de entryMonths
 */
export function entryDays(entries, months) {
  const byMonth = {};
  const open = Object.entries(entries).filter(([date, count]) => count > 0 && months[monthOf(date)]);
  for (const [date, count] of open) (byMonth[date.slice(0, 7)] ??= []).push(count);
  const byDay = Array.from({ length: 7 }, () => []);
  for (const [date, count] of open) byDay[weekdayOf(date)].push(count / average(byMonth[date.slice(0, 7)]));
  const usual = Math.max(...byDay.map((counts) => counts.length));
  return toRatios(byDay.map((counts) => (counts.length < OPEN_SHARE * usual ? 0 : median(counts))));
}

function correlation(a, b) {
  const [ma, mb] = [average(a), average(b)];
  const sum = (f) => a.reduce((total, _, i) => total + f(a[i] - ma, b[i] - mb), 0);
  return sum((x, y) => x * y) / Math.sqrt(sum((x) => x * x) * sum((_, y) => y * y));
}

/** Ressemblance des deux années les plus différentes : 1 = même saison chaque année. */
export function agreement(years) {
  const pairs = years.flatMap((a, i) => years.slice(i + 1).map((b) => correlation(a, b)));
  return Math.min(...pairs);
}

/** Les `count` valeurs les plus basses, hors `skip` ; aucune si l'écart est trop faible pour conseiller. */
function calmest(ratios, count, minSpread, skip) {
  const usable = ratios.map((_, i) => i).filter((i) => ratios[i] && i !== skip); // ni fermé, ni inconnu
  const values = usable.map((i) => ratios[i]);
  if (Math.max(...values) < minSpread * Math.min(...values)) return [];
  return usable.sort((a, b) => ratios[a] - ratios[b]).slice(0, count);
}

/** Les 3 mois les plus calmes, dans l'ordre où ils se suivent après le plus chargé. */
export function calmestMonths(months) {
  const busiest = months.indexOf(Math.max(...months));
  return calmest(months, 3, 1.25).sort((a, b) => ((a - busiest + 12) % 12) - ((b - busiest + 12) % 12));
}

/** Les 2 jours d'ouverture les plus calmes, dans l'ordre de la semaine. */
export const calmestDays = (days, closed) => calmest(days, 2, 1.15, closed).sort((a, b) => a - b);
