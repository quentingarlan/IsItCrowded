# Crowded

Site statique (Vite, Leaflet) : quand visiter des sites touristiques au calme. Textes, commentaires
et messages de commit en français. Le `README.md` explique les sources, le calcul et les sites écartés.

| Fichier | Rôle |
|---|---|
| `src/places.js` | `SOURCES` (pays, lien, méthode) et `places` (les sites) |
| `scripts/update-attendance.mjs` | Télécharge les sources ; contient aussi les chiffres recopiés à la main |
| `src/attendance.json` | Généré : ne jamais le modifier à la main |
| `src/attendance.js` | Calcul des rapports à la moyenne |
| `site.html`, `src/page.js`, `vite.config.js` | Une page HTML par site et `sitemap.xml`, générés au build |

## Mettre à jour toutes les données

À faire début mars et début septembre. « Mets à jour les données » veut dire toutes ces étapes.

1. **Compléter les sources manuelles** si une nouvelle année est parue (section suivante).
2. **Régénérer** : `npm run attendance`. Tout le reste est téléchargé, sans clé. Le fichier n'est
   écrit que si toutes les sources répondent.
3. **Comparer** avec la version commitée ; cette commande liste les sites dont un mois a bougé de plus de 0,15 :
   ```
   node -e "const o=JSON.parse(require('child_process').execSync('git show HEAD:src/attendance.json')).places,n=JSON.parse(require('fs').readFileSync('src/attendance.json','utf8')).places;for(const k in n)if(o[k]){const m=n[k].months.flatMap((v,i)=>Math.abs(v-o[k].months[i])>0.15?[(i+1)+': '+o[k].months[i]+' > '+v]:[]);if(m.length)console.log(k,m.join(', '))}"
   ```
   Un gros écart doit s'expliquer (travaux, fermeture, année qui sort de la médiane).
4. **Vérifier** : `npm test` et `npm run build`.
5. **Mettre à jour le README** : colonne « Période » du tableau des sources, et mois écartés en
   Île-de-France s'ils ont changé (valeurs `null` dans le JSON).
6. **Résumer** : périodes avant et après, sites qui ont bougé, avertissements, sources manuelles
   sans nouveauté. Ne commiter ou déployer (`npm run deploy`) que si c'est demandé.

## Sources manuelles

Constantes de `scripts/update-attendance.mjs`. Chaque ligne est une année, de janvier à décembre.

| Constante | Source | Parution |
|---|---|---|
| `ITALIE` (période : `mic`) | [Ministero della Cultura](https://statistica.cultura.gov.it/?page_id=616) : page de l'année, `Tav_5`, tableau des **entrées** (visitatori ou ingressi), pas celui des recettes (introiti) | Irrégulière : mai à novembre |
| `ANDALOUSIE` (période : `andalousie`) | Junta de Andalucía, « Estadística de la Red de Espacios Culturales », tableau 1. Le PDF 2025 est lié dans `SOURCES` | Juin |
| `OCEANOPOLIS` (période : `brest`) | Brest métropole, rapport annuel du délégataire d'Océanopolis, entrées mensuelles (page 50 en 2024) | Chaque année |

Pour ajouter une année :

- Recopier les 12 mois, puis vérifier que leur somme égale le total annuel publié.
- Garder les 4 dernières années normales au plus : retirer la plus ancienne au-delà. Écarter une
  année perturbée (Covid, travaux) et le noter en commentaire.
- Mettre à jour `start` et `end` de la période, le commentaire au-dessus de la constante et, dans
  `SOURCES`, le lien ou les années citées (`andalousie`, `brest`).
- Ne jamais inventer ni extrapoler un chiffre : sans publication, laisser les années en place.

Revoir aussi chaque année les conseils (`tips`) du Mont-Saint-Michel et d'Océanopolis.

## Si la mise à jour échoue

| Message | Cause probable |
|---|---|
| « Les trimestres ne forment pas une année » | Île-de-France Mobilités en plein renouvellement (fin février, fin août) : réessayer quelques jours plus tard |
| « Catégorie de titre inconnue » | Nouveau type de billet : décider s'il est occasionnel (`OCCASIONAL`) ou un abonnement (`SUBSCRIBERS`) |
| « Station introuvable », « identifiant introuvable » | Code renommé par la source : corriger `ids` dans `src/places.js` |
| « années incomplètes », « Années manquantes », « année incomplète » | Trou dans les données publiées : regarder la source avant de changer le code |
| « saison peu régulière » (avertissement) | Accord entre années sous 0,85 : proposer de retirer le site, ne pas baisser le seuil |

Ne pas contourner ces contrôles : ils évitent de publier des courbes fausses.

## Ajouter un site ou un pays

- **Site** : une ligne dans `places`, avec `article` = titre exact sur fr.wikipedia.org (les
  redirections ne marchent pas), puis `npm run attendance`. Critères de choix : README, « Choix des sites ».
- **Nom** : il donne l'adresse de la page (`/sites/….html`). Ne pas renommer un site déjà en ligne sans prévenir.
- **Source** : une entrée dans `SOURCES`, une fonction de chargement et une clé dans `loaded`, **dans
  le même ordre** (un test le vérifie). Le filtre par pays se remplit tout seul.
- **Nombres de sites** : mettre à jour `index.html` (4 fois) et `README.md` (total, par pays, et
  nombre de sites estimés par les hôtels).
