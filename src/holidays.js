const SCHOOL_API = "https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records";
const PUBLIC_API = "https://calendrier.api.gouv.fr/jours-feries/metropole.json";
const DAY = 86_400_000;

const parisFormat = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Europe/Paris",
});
/** Date « AAAA-MM-JJ » à Paris. */
export const parisDay = (time) => parisFormat.format(new Date(time));
const dayBefore = (date) => new Date(Date.parse(date) - DAY).toISOString().slice(0, 10);

async function getJson(url, fetchFn) {
  const response = await fetchFn(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${new URL(url).hostname} a répondu ${response.status}`);
  return response.json();
}

/**
 * Vacances scolaires (zones A, B et C) en cours et prochaines.
 * @returns {Promise<{ current: object[], next: object | undefined }>} { name, start, end, zones }, bornes incluses
 */
export async function fetchSchoolHolidays(today, fetchFn = fetch) {
  const fields = "description,population,start_date,end_date,zones";
  const params = new URLSearchParams({
    select: fields,
    group_by: fields, // une ligne par zone au lieu d'une par académie
    where: `end_date >= date'${today}' and zones like 'Zone'`,
    order_by: "start_date",
    limit: "100",
  });
  const { results } = await getJson(`${SCHOOL_API}?${params}`, fetchFn);

  const periods = new Map();
  for (const { description: name, population, start_date, end_date, zones } of results) {
    // « Début des vacances d'été » : date isolée, publiée avant que la fin soit connue.
    if (population === "Enseignants" || name.startsWith("Début") || !/^Zone [ABC]$/.test(zones)) continue;
    const start = parisDay(start_date);
    const back = parisDay(end_date); // jour de la reprise, sauf pour un pont d'un seul jour
    const end = back > start ? dayBefore(back) : back;
    if (end < today) continue;
    const key = `${name}|${start}|${end}`;
    if (!periods.has(key)) periods.set(key, { name, start, end, zones: [] });
    periods.get(key).zones.push(zones.slice(-1));
  }
  const sorted = [...periods.values()].sort((a, b) => a.start.localeCompare(b.start));
  for (const period of sorted) period.zones.sort();
  return { current: sorted.filter((p) => p.start <= today), next: sorted.find((p) => p.start > today) };
}

/** @returns {Promise<{ date: string, name: string } | undefined>} aujourd'hui compris */
export async function fetchNextPublicHoliday(today, fetchFn = fetch) {
  const [date, name] = Object.entries(await getJson(PUBLIC_API, fetchFn)).filter(([d]) => d >= today).sort()[0] ?? [];
  return date && { date, name };
}
