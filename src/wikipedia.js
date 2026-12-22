const TITLES_PER_REQUEST = 50; // limite de l'API
const MAX_REQUESTS = 20; // garde-fou contre une pagination sans fin

// Règles de https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits
const MAX_CONCURRENT = 3;
const MAX_RETRIES = 2;
const DEFAULT_RETRY_SECONDS = 5;
const MAX_RETRY_SECONDS = 60;

/** Langue des titres de places.js. */
export const MAIN_LANGUAGE = "fr";
export const OTHER_LANGUAGES = ["en", "de", "es", "it", "nl"];

/**
 * Consultations quotidiennes sur 60 jours, par lieu et par langue.
 * Une langue secondaire en échec est omise et listée dans `failed`.
 * @returns {Promise<{ places: Map<string, object[]>, failed: string[] }>}
 */
export async function fetchAllLanguages(articles, fetchFn = fetch) {
  const [main, ...others] = await Promise.allSettled([
    fetchLanguage(MAIN_LANGUAGE, new Map(articles.map((a) => [a, a])), fetchFn),
    ...OTHER_LANGUAGES.map(async (lang) =>
      fetchLanguage(lang, await fetchTranslations(articles, lang, fetchFn), fetchFn),
    ),
  ]);
  if (main.status === "rejected") throw main.reason;
  const failed = OTHER_LANGUAGES.filter((_, i) => others[i].status === "rejected");
  for (const result of others) {
    if (result.status === "rejected") console.warn("Langue Wikipédia ignorée :", result.reason);
  }
  const loaded = [main, ...others].filter((r) => r.status === "fulfilled").map((r) => r.value);
  return { places: combine(articles, loaded), failed };
}

async function fetchLanguage(lang, titles, fetchFn) {
  return { lang, titles, views: await fetchPageviews(lang, [...titles.values()], fetchFn) };
}

/**
 * Regroupe les langues par lieu. `published` contient les jours publiés dans la
 * langue, tous lieux confondus : il distingue « aucune vue » de « pas encore connu ».
 */
export function combine(articles, loaded) {
  const sources = loaded.map((source) => {
    const published = new Set();
    for (const views of source.views.values()) {
      for (const [date, count] of Object.entries(views)) if (count != null) published.add(date);
    }
    return { ...source, published };
  });

  const result = new Map();
  for (const article of articles) {
    const languages = [];
    for (const { lang, titles, views, published } of sources) {
      const title = titles.get(article);
      if (views.has(title)) languages.push({ lang, title, views: views.get(title), published });
    }
    result.set(article, languages);
  }
  return result;
}

/** @returns {Promise<Map<string, string>>} titre français -> titre dans `lang` */
export async function fetchTranslations(articles, lang, fetchFn = fetch) {
  const result = new Map();
  await query(MAIN_LANGUAGE, articles, { prop: "langlinks", lllang: lang, lllimit: "max" }, fetchFn, (page) => {
    if (page.langlinks?.[0]) result.set(page.title, page.langlinks[0].title);
  });
  return result;
}

/** @returns {Promise<Map<string, Record<string, number | null>>>} titre -> { "AAAA-MM-JJ": vues } */
export async function fetchPageviews(lang, titles, fetchFn = fetch) {
  const result = new Map();
  await query(lang, titles, { prop: "pageviews", pvipdays: "60" }, fetchFn, (page) => {
    if (page.pageviews) result.set(page.title, { ...result.get(page.title), ...page.pageviews });
  });
  return result;
}

async function query(lang, titles, options, fetchFn, onPage) {
  for (let i = 0; i < titles.length; i += TITLES_PER_REQUEST) {
    const group = titles.slice(i, i + TITLES_PER_REQUEST).join("|");
    let next = {};
    for (let n = 0; next; n++) {
      if (n >= MAX_REQUESTS) throw new Error("Pagination Wikipédia trop longue");
      const params = new URLSearchParams({
        action: "query",
        format: "json",
        formatversion: "2",
        origin: "*", // requis pour les appels depuis un navigateur
        titles: group,
        ...options,
        ...next,
      });
      const response = await politeFetch(`https://${lang}.wikipedia.org/w/api.php?${params}`, fetchFn);
      if (!response.ok) throw new Error(`Wikipédia (${lang}) a répondu ${response.status}`);
      const body = await response.json();
      if (body.error) throw new Error(body.error.info);
      for (const page of body.query?.pages ?? []) onPage(page);
      next = body.continue;
    }
  }
}

let active = 0;
const waiting = [];

/** Limite les appels simultanés et réessaie quand Wikipédia demande de patienter. */
async function politeFetch(url, fetchFn) {
  if (active >= MAX_CONCURRENT) await new Promise((resolve) => waiting.push(resolve));
  else active++;
  try {
    for (let attempt = 0; ; attempt++) {
      const response = await fetchFn(url, { signal: AbortSignal.timeout(20_000) });
      const busy = response.status === 429 || response.status === 503;
      if (!busy || attempt >= MAX_RETRIES) return response;
      const header = response.headers.get("retry-after");
      const seconds = header === null || Number.isNaN(Number(header)) ? DEFAULT_RETRY_SECONDS : Number(header);
      if (seconds > MAX_RETRY_SECONDS) return response;
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    }
  } finally {
    // La place est transmise directement au suivant, sinon libérée.
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}