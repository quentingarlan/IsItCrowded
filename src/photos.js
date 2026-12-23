const BATCH = 50; // titres au plus par appel (limite de l'API)

/**
 * Photo principale de chaque article français, servie directement par Wikimedia.
 * `page` mène à la fiche du fichier, où figurent l'auteur et la licence.
 * @returns {Promise<Map<string, { src: string, page: string }>>} titre -> photo
 */
export async function fetchPhotos(articles, fetchFn = fetch) {
  const batches = [];
  for (let i = 0; i < articles.length; i += BATCH) batches.push(articles.slice(i, i + BATCH));
  const maps = await Promise.all(batches.map((batch) => fetchBatch(batch, fetchFn)));
  return new Map(maps.flatMap((map) => [...map]));
}

async function fetchBatch(articles, fetchFn) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    origin: "*", // requis pour les appels depuis un navigateur
    titles: articles.join("|"),
    prop: "pageimages",
    piprop: "thumbnail|name",
    pithumbsize: "500",
    pilimit: "max",
  });
  const response = await fetchFn(`https://fr.wikipedia.org/w/api.php?${params}`, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Wikipédia a répondu ${response.status}`);
  const body = await response.json();
  if (body.error) throw new Error(body.error.info);
  const photos = new Map();
  for (const { title, thumbnail, pageimage } of body.query?.pages ?? []) {
    if (!thumbnail) continue;
    photos.set(title, { src: thumbnail.source, page: `https://fr.wikipedia.org/wiki/Fichier:${encodeURIComponent(pageimage)}` });
  }
  return photos;
}
