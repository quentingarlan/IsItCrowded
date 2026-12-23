# Crowded

Quand visiter 153 sites touristiques au calme, en France (54), Allemagne (23), Italie (23),
Espagne (22), Suisse (14), Angleterre (9) et Belgique (8) : les mois et, si la source le permet, les jours de la
semaine les moins chargés.

> **Attention** : c'est un profil des années passées, pas du temps réel. Les sites
> d'Orléans, de l'Isère, d'Andalousie (sauf Cordoue et Cadix), d'Angleterre et Océanopolis s'appuient sur leurs vraies entrées. Ceux d'Île-de-France
> sont estimés d'après les stations voisines, sans les visiteurs venus à pied, en
> car ou en voiture. Ceux d'Italie sont estimés d'après les entrées de tous les musées
> d'État de leur région, et les 100 autres d'après les hôtels du département, de la ville,
> de la province ou de la région, sans aucune mesure sur place : deux sites de la même
> zone ont donc la même courbe. Chaque fiche indique sa méthode et sa source.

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
| [Brest métropole](https://brest.fr/), rapport du délégataire 2024, p. 50 | Entrées d'Océanopolis par mois | 2019, 2022, 2023 | À la main, chaque année | Non précisée |
| [Insee](https://www.data.gouv.fr/datasets/frequentation-des-hebergements-touristiques) | Nuitées d'hôtel par département et par mois | 4 dernières années | Chaque mois | Etalab 2.0 |
| [INE](https://www.ine.es/jaxiT3/Tabla.htm?t=2078) (Espagne) | Nuitées d'hôtel par ville touristique et par mois | 4 dernières années | Chaque mois | CC BY 4.0 |
| [Junta de Andalucía](https://www.juntadeandalucia.es/sites/default/files/2026-06/EspaciosCulturales25.pdf), rapports annuels, tableau 1 | Entrées par site et par mois | 2022 à 2025 | À la main, en juin | Non précisée |
| [Office fédéral de la statistique](https://www.pxweb.bfs.admin.ch/pxweb/fr/px-x-1003020000_101/) (Suisse) | Nuitées d'hôtel par commune et par mois | 4 dernières années | Chaque mois | Source à citer |
| [Eurostat](https://ec.europa.eu/eurostat/databrowser/view/tour_occ_nin2m/default/table) (Belgique, Allemagne) | Nuitées par province ou région et par mois, campings et gîtes compris | 4 dernières années | Chaque année | CC BY 4.0 |
| [DCMS](https://www.gov.uk/government/statistical-data-sets/museums-and-galleries-monthly-visits) (Angleterre) | Entrées des musées nationaux par mois | Depuis 2023 | Chaque trimestre | OGL 3.0 |
| [Ministero della Cultura](https://statistica.cultura.gov.it/?page_id=616) (Italie), enquête annuelle, tableau 5 | Entrées des musées d'État par région et par mois | 2023 à 2025 | À la main, chaque année | Non précisée |

`npm run attendance` régénère `src/attendance.json` en quelques secondes, sans clé.
À relancer deux fois par an, début mars et début septembre. Les sources doivent
rester citées. Les entrées d'Océanopolis, d'Andalousie et d'Italie sont recopiées dans
`scripts/update-attendance.mjs`. La partie Île-de-France du fichier se partage sous licence ODbL.

## Calcul

Chaque valeur est un écart à la moyenne du site lui-même : deux sites ne se comparent
pas en nombre de visiteurs. « Plus calme » jusqu'à 0,9 fois la moyenne, « plus
chargé » à partir de 1,1.

**Entrées réelles (Orléans, Isère, Océanopolis, Andalousie, Angleterre)**

- **Mois** : entrées par jour du mois, médiane de 4 années. Sous 15 % de la moyenne,
  le site est considéré comme fermé et le mois n'est jamais conseillé.
- **Jour** : seulement à Orléans, les autres ne publiant que des totaux mensuels.
- **Océanopolis** : 2020 et 2021 (Covid) et 2024 (pavillons fermés dès septembre) sont
  écartées. Janvier apparaît fermé, car le site l'a été presque tout le mois en 2022
  et 2023, mais pas en 2019 ni en 2024.

**Estimation par les hôtels (Insee)**

- **Mois** : nuitées d'hôtel du département par jour du mois, médiane de 4 années. Pas
  de donnée par jour de la semaine.
- **Fiabilité** : comparée aux 14 autres sites en décembre 2026 (2022-2025), la saison
  des hôtels suit bien Disneyland (corrélation 0,93), Versailles (0,84), l'hôtel
  Groslot et la Maison de Jeanne d'Arc (0,82 et 0,88), moins bien les sites parisiens
  (0,61 à 0,84). Elle échoue dans l'Isère (0,21 à 0,48, à cause du ski) et au Parc
  floral, fermé l'hiver.
- **Contrôle à Brest** : les hôtels du Finistère suivent la forme de la saison
  d'Océanopolis (corrélation 0,80), mais seuls 6 mois sur 12 ont le même niveau. Mai,
  juin et septembre y sont calmes alors que les hôtels les annoncent chargés ; juillet
  et août pèsent environ 40 % des entrées, contre 28 % des nuitées. L'estimation est
  donc un ordre de grandeur, surtout pour les sites familiaux ou couverts.
- **Pics sous-estimés** : à Orléans, août vaut 2,3 fois la moyenne dans les deux
  musées, 1,3 fois dans les hôtels.

- **Vérification au Mont-Saint-Michel** : juillet et août 2025 pèsent 26,2 % de l'année
  dans les hôtels de la Manche, 26,3 % à l'abbaye, mais 32 % sur le Mont entier. Les
  deux conseils de sa fiche (`tips` dans `src/places.js`) viennent des bilans 2025
  et 2026 de l'établissement public, relayés par la CCI et la presse : à revoir
  chaque année.

**Pays voisins**

- **Même calcul** : médiane de 4 années, par mois seulement (aucune source ne donne les jours).
- **Angleterre** : 2022 est écartée, car la reprise après le Covid y était encore en cours.
- **Suisse** : pour Chillon et les chutes du Rhin, hôtels de la commune voisine (Montreux,
  Schaffhouse).
- **Belgique** : seul le total de la province est ouvert. Les campings et les gîtes
  gonflent sans doute l'été, surtout en Ardenne (Namur, Bastogne).
- **Allemagne** : même source que la Belgique, par région (« Regierungsbezirk » ou petit
  Land). Autour de Neuschwanstein, le ski en Allgäu gonfle un peu février.
- **Italie** : le ministère publie les entrées par site à l'année seulement, et par mois à la
  région seulement. La courbe est donc celle de tous les musées d'État de la région. Elle
  est surtout portée par les plus grands : en 2025, le Colisée fait la moitié des entrées
  du Latium, Pompéi 40 % de celles de Campanie, les Offices, le palais Pitti et Boboli
  57 % de celles de Toscane. Elle est moins sûre pour les petits sites. 2025 compte les
  ingressi (entrées), 2023 et 2024 les visiteurs : sans effet, chaque année étant rapportée à
  sa propre moyenne.
- **Contrôle à Grenade** : les hôtels de la ville suivent moyennement les entrées de l'Alhambra
  (corrélation 0,79, même niveau 5 mois sur 12). L'estimation reste un ordre de grandeur.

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
100 sites estimés par les hôtels, que rien ne permet de vérifier sur place.

| Sites | Critère |
|---|---|
| Louvre, Orsay, Versailles, Cité des sciences | Chute d'environ 40 % le jour de fermeture |
| Tour Eiffel, Notre-Dame, Sacré-Cœur (funiculaire), Tuileries, Concorde | Hausse d'au moins 30 % le samedi |
| Disneyland Paris | Gare à l'entrée des parcs |
| Orléans, Isère, Océanopolis, Andalousie, Angleterre | Même saison chaque année : corrélation d'au moins 0,85 entre deux années |
| Italie | Site géré par l'État ; accord d'au moins 0,85 entre années pour la région |
| Les 100 sites estimés par les hôtels | Grand site accessible toute l'année ; zone sans saison de ski visible ni ville de plus de 400 000 habitants ; accord d'au moins 0,85 entre années |

Écartés :

- Arc de triomphe, Panthéon, Fontainebleau : d'autres voyageurs dominent.
- Ille-et-Vilaine (Rennes, Saint-Malo, Fougères) : Rennes pèse trop dans les hôtels, et
  aucune entrée mensuelle récente n'est ouverte.
- Corse : trop peu de données d'hôtel l'hiver.
- Musée dauphinois, musée des Beaux-Arts d'Orléans et autres musées des mêmes
  sources : la fréquentation dépend trop des expositions.
- Dune du Pilat : pas d'entrées mensuelles ouvertes, et Bordeaux pèse sans doute trop
  dans les hôtels de Gironde.
- Barcelone, Madrid, Séville (centre), Valence, Bruxelles, Anvers, Zurich : plus de 400 000
  habitants, les voyages d'affaires pèsent trop, et aucune entrée mensuelle ouverte n'a été
  trouvée pour la Sagrada Família ni l'Atomium.
- Bruges et Ypres : la côte pèse trop dans les nuitées de Flandre-Occidentale.
- British Museum, National Gallery, Tate Britain, V&A, Alcazaba d'Almería, Baelo Claudia, Ronda :
  saison trop irrégulière (moins de 0,85).
- Zermatt, Grindelwald et autres stations suisses : la saison de ski domine.
- Berlin, Hambourg, Munich, Cologne, Francfort, Nuremberg, Dresde, Leipzig et leurs régions :
  plus de 400 000 habitants, donc aussi Rothenburg, dans la région de Nuremberg.
- Musées de Munich (Deutsches Museum, Lenbachhaus…) : entrées mensuelles ouvertes, mais saison
  trop irrégulière (0,70 au mieux).
- Côtes allemandes (Lübeck, Schwerin, Lunebourg) : les plages dominent les nuitées.
- Piémont, Ombrie et Ligurie : saison des musées d'État trop irrégulière (0,84, 0,64 et 0,78).
- Vatican, place Saint-Marc, tour de Pise, Sienne, Sicile : hors des musées d'État italiens. Les
  nuitées régionales ne les remplacent pas, car les plages les dominent.
- Stonehenge, Bath et autres sites anglais hors musées nationaux : pas de source trouvée.

Pour les autres grands sites français, aucune entrée mensuelle ouverte n'a été trouvée en décembre
2026. Le ministère de la Culture les collecte (panel mensuel de Patrimostat) mais n'en
publie que le total.

Pour en ajouter un : `src/places.js`, puis `npm run attendance`, qui signale une saison
trop irrégulière. Une nouvelle source demande aussi une fonction de chargement dans
`scripts/update-attendance.mjs`.

## Vacances et jours fériés

France seulement : ceux des pays voisins ne sont pas affichés.

Chargés à chaque visite, sans clé, depuis data.education.gouv.fr (zones A, B et C)
et calendrier.api.gouv.fr (métropole, sans les deux jours propres à
l'Alsace-Moselle). Si une source échoue, sa ligne est simplement absente.

## Référencement

`npm run build` crée une page HTML par site (`/sites/colisee-rome.html`), à partir du modèle
`site.html` et de `src/page.js` : mois et jours calmes, tableau, source, sites proches, titre,
description et données structurées. L'accueil liste toutes ces pages et `sitemap.xml` est généré.
Tout est lisible sans JavaScript, sauf la photo.

L'adresse vient du nom du site : le renommer crée une nouvelle adresse et supprime l'ancienne.

## Photos

La photo de chaque fiche est l'image principale de l'article Wikipédia français. Elle
est chargée depuis Wikimedia à chaque visite, rien n'est stocké ici. Garder le lien
« auteur et licence » sous la photo : la plupart des licences l'exigent.
