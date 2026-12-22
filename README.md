# Crowded

Carte de 33 sites touristiques français indiquant s'ils suscitent plus ou moins
d'intérêt que d'habitude.

> **Attention** : l'indicateur vient des consultations de Wikipédia, additionnées
> en six langues (français, anglais, allemand, espagnol, italien, néerlandais).
> Il mesure l'intérêt en ligne, pas la foule sur place. Un reportage télévisé
> peut faire bondir un lieu sans qu'il soit plus visité.

## Lancer

```
npm install
npm run dev
```

`npm test` lance les tests, `npm run build` génère un site statique dans `dist/`.

## Déployer

`npm run deploy` publie sur https://isitcrowded.sitedemalade.com (AWS : S3 privé,
CloudFront, certificat HTTPS, DNS Route 53). La commande est relançable pour
chaque mise à jour.

Prérequis, une seule fois : installer l'AWS CLI (`winget install Amazon.AWSCLI`)
et se connecter au compte qui héberge la zone `sitedemalade.com`. Pour utiliser
un profil précis : `npm run deploy -- -AwsProfile perso`.

## Calcul

Les 7 derniers jours publiés sont comparés à la semaine médiane des 52 dernières
semaines. La saison compte donc : un lieu délaissé en hiver ressort en « moins ».

Une vue en français compte triple, les autres langues comptent une fois
(`WEIGHTS` dans `src/stats.js`).

Le niveau annuel est stocké dans `src/reference.json`. À rafraîchir tous les
quelques mois : `npm run reference -- --all` (environ 20 minutes, car Wikipédia
limite les scripts anonymes ; voir `scripts/update-reference.mjs`).

| Rapport | Niveau |
|---|---|
| ≥ 2 | Beaucoup plus |
| ≥ 1,25 | Plus |
| entre les deux | Comme d'habitude |
| ≤ 0,8 | Moins |
| ≤ 0,5 | Beaucoup moins |

Un écart inférieur à 2 × √(3 × niveau habituel) est considéré comme du bruit, donc
« comme d'habitude ».

## Modifier

- **Ajouter un lieu** : `src/places.js`, avec le titre exact de l'article
  français. Les titres des autres langues sont trouvés automatiquement.
  Lancer ensuite `npm run reference` pour récupérer son année.
- **Changer les langues** : `OTHER_LANGUAGES` dans `src/wikipedia.js`.
- **Changer de source** (affluence réelle, par exemple BestTime) : remplacer
  `src/wikipedia.js`, et adapter `src/stats.js` si la source fournit déjà un
  niveau habituel. Une API à clé demandera un petit serveur pour ne pas exposer
  la clé dans le navigateur.
