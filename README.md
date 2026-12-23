# Crowded

Quand visiter 18 sites touristiques français au calme : les mois et, si la source le
permet, les jours de la semaine les moins chargés.

> **Attention** : c'est un profil des années passées, pas du temps réel. Les sites
> d'Orléans et de l'Isère s'appuient sur leurs vraies entrées. Ceux d'Île-de-France
> sont estimés d'après les stations voisines, sans les visiteurs venus à pied, en
> car ou en voiture. Mont-Saint-Michel, Chambord, Carcassonne et pont du Gard sont
> estimés d'après les hôtels du département, sans aucune mesure sur place. Chaque
> fiche indique sa méthode et sa source.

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

## Données

| Source | Contenu | Période | Mise à jour | Licence |
|---|---|---|---|---|
| [Île-de-France Mobilités](https://data.iledefrance-mobilites.fr/) | Validations par station et par jour | 12 derniers mois publiés | Fin février et fin août | ODbL |
| [Département de l'Isère](https://opendata.isere.fr/explore/dataset/musees-departementaux-frequentation/) | Entrées par musée et par mois | 4 dernières années | Janvier | Etalab 2.0 |
| [Ville d'Orléans](https://data.orleans-metropole.fr/explore/dataset/frequentation-par-heure/) | Entrées par site et par heure | 4 dernières années | Chaque jour | Etalab 2.0 |
| [Insee](https://www.data.gouv.fr/datasets/frequentation-des-hebergements-touristiques) | Nuitées d'hôtel par département et par mois | 4 dernières années | Chaque mois | Etalab 2.0 |

`npm run attendance` régénère `src/attendance.json` en quelques secondes, sans clé.
À relancer deux fois par an, début mars et début septembre. Les sources doivent
rester citées, et la partie Île-de-France du fichier se partage sous licence ODbL.

## Calcul

Chaque valeur est un écart à la moyenne du site lui-même : deux sites ne se comparent
pas en nombre de visiteurs. « Plus calme » jusqu'à 0,9 fois la moyenne, « plus
chargé » à partir de 1,1.

**Entrées réelles (Orléans, Isère)**

- **Mois** : entrées par jour du mois, médiane de 4 années. Sous 15 % de la moyenne,
  le site est considéré comme fermé et le mois n'est jamais conseillé.
- **Jour** : seulement à Orléans, l'Isère ne publiant que des totaux mensuels.

**Estimation par les hôtels (Insee)**

- **Mois** : nuitées d'hôtel du département par jour du mois, médiane de 4 années. Pas
  de donnée par jour de la semaine.
- **Fiabilité** : comparée aux 14 autres sites en décembre 2026 (2022-2025), la saison
  des hôtels suit bien Disneyland (corrélation 0,93), Versailles (0,84), l'hôtel
  Groslot et la Maison de Jeanne d'Arc (0,82 et 0,88), moins bien les sites parisiens
  (0,61 à 0,84). Elle échoue dans l'Isère (0,21 à 0,48, à cause du ski) et au Parc
  floral, fermé l'hiver.
- **Pics sous-estimés** : à Orléans, août vaut 2,3 fois la moyenne dans les deux
  musées, 1,3 fois dans les hôtels.

**Estimation par les stations (Île-de-France)**

- **Billets occasionnels seulement** : les abonnements (Navigo, Imagine R,
  Améthyste, Solidarité Transport) sont écartés, car ils reflètent surtout les
  trajets quotidiens.
- **Mois** : journée médiane du mois. **Jour** : chaque journée est rapportée à son
  mois, puis on prend la médiane.
- **Mois incomplets** : un mois est écarté si l'une des stations du site a moins de
  25 jours de validations, ou moins de 40 % de son niveau habituel (travaux). C'est
  le cas de juillet et août à Versailles, Orsay et la tour Eiffel, ainsi que de
  novembre pour cette dernière. La moyenne de ces sites est calculée sans ces mois.
- **Une seule année** : les précédentes ne sont pas comparables, car les catégories de
  billets ont changé jusqu'au printemps 2025 environ.

## Choix des sites

Un site est retenu si ses données suivent visiblement les visiteurs. Exception : les
quatre sites estimés par les hôtels, que rien ne permet de vérifier sur place.

| Sites | Critère |
|---|---|
| Louvre, Orsay, Versailles | Chute d'environ 40 % le jour de fermeture |
| Tour Eiffel, Notre-Dame, Sacré-Cœur (funiculaire) | Hausse d'au moins 30 % le samedi |
| Disneyland Paris | Gare à l'entrée des parcs |
| Orléans, Isère | Même saison chaque année : corrélation d'au moins 0,85 entre deux années |
| Mont-Saint-Michel, Chambord, Carcassonne, pont du Gard | Grand site ouvert toute l'année, département sans ski ni grande métropole |

Écartés :

- Arc de triomphe, Panthéon, Fontainebleau : d'autres voyageurs dominent.
- Musée dauphinois, musée des Beaux-Arts d'Orléans et autres musées des mêmes
  sources : la fréquentation dépend trop des expositions.
- Dune du Pilat : pas d'entrées mensuelles ouvertes, et Bordeaux pèse sans doute trop
  dans les hôtels de Gironde.

Pour les grands sites, aucune entrée mensuelle ouverte n'a été trouvée en décembre
2026. Le ministère de la Culture les collecte (panel mensuel de Patrimostat) mais n'en
publie que le total.

Pour en ajouter un : `src/places.js`, puis `npm run attendance`, qui signale une saison
trop irrégulière. Une nouvelle source demande aussi une fonction de chargement dans
`scripts/update-attendance.mjs`.

## Vacances et jours fériés

Chargés à chaque visite, sans clé, depuis data.education.gouv.fr (zones A, B et C)
et calendrier.api.gouv.fr (métropole, sans les deux jours propres à
l'Alsace-Moselle). Si une source échoue, sa ligne est simplement absente.

## Photos

La photo de chaque fiche est l'image principale de l'article Wikipédia français. Elle
est chargée depuis Wikimedia à chaque visite, rien n'est stocké ici. Garder le lien
« auteur et licence » sous la photo : la plupart des licences l'exigent.
