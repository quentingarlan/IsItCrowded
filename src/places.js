/** `method` : ce que mesurent les chiffres, affiché sur chaque fiche. */
export const SOURCES = {
  idfm: { name: "Île-de-France Mobilités", url: "https://data.iledefrance-mobilites.fr/", method: "Estimation d'après les billets validés dans les stations voisines" },
  isere: { name: "Département de l'Isère", url: "https://opendata.isere.fr/explore/dataset/musees-departementaux-frequentation/", method: "Entrées réelles du site" },
  orleans: { name: "Ville d'Orléans", url: "https://data.orleans-metropole.fr/explore/dataset/frequentation-par-heure/", method: "Entrées réelles du site" },
  insee: { name: "Insee", url: "https://www.data.gouv.fr/datasets/frequentation-des-hebergements-touristiques", method: "Estimation d'après les hôtels du département" },
};

// Seulement les sites dont les données suivent vraiment les visiteurs (voir README).
// `ids` : identifiants dans la source : station (idfm), numéro (isere), nom (orleans)
// ou département (insee).
// `closed` : jour de fermeture hebdomadaire (0 = lundi), jamais conseillé.
// `article` : titre exact sur fr.wikipedia.org, pour la photo ; facultatif.
export const places = [
  { name: "Tour Eiffel", article: "Tour Eiffel", lat: 48.8583, lon: 2.2945, source: "idfm", ids: ["BIR-HAKEIM", "TROCADERO", "CHAMP DE MARS-TOUR EIFFEL"] },
  { name: "Musée du Louvre", article: "Musée du Louvre", lat: 48.8611, lon: 2.3358, source: "idfm", ids: ["PALAIS-ROYAL"], closed: 1 },
  { name: "Notre-Dame de Paris", article: "Cathédrale Notre-Dame de Paris", lat: 48.8531, lon: 2.3497, source: "idfm", ids: ["CITE"] },
  { name: "Sacré-Cœur", article: "Basilique du Sacré-Cœur de Montmartre", lat: 48.8869, lon: 2.3431, source: "idfm", ids: ["FUNICULAIRE"] },
  { name: "Musée d'Orsay", article: "Musée d'Orsay", lat: 48.86, lon: 2.328, source: "idfm", ids: ["MUSEE D'ORSAY", "SOLFERINO"], closed: 0 },
  { name: "Château de Versailles", article: "Château de Versailles", lat: 48.8048, lon: 2.1204, source: "idfm", ids: ["VERSAILLES RG", "VERSAILLES CH", "VERSAILLES RD"], closed: 0 },
  { name: "Disneyland Paris", article: "Disneyland Paris", lat: 48.8706, lon: 2.7801, source: "idfm", ids: ["M.L.V.CHESSY"] },
  { name: "Parc floral d'Orléans", article: "Parc floral de la Source", lat: 47.8475, lon: 1.9378, source: "orleans", ids: ["PARC FLORAL DE LA SOURCE"] },
  { name: "Hôtel Groslot (Orléans)", article: "Hôtel Groslot", lat: 47.9027, lon: 1.9081, source: "orleans", ids: ["HOTEL GROSLOT"] },
  { name: "Maison de Jeanne d'Arc (Orléans)", lat: 47.9009, lon: 1.9027, source: "orleans", ids: ["MAISON DE JEANNE D'ARC"], closed: 0 },
  { name: "Musée de la Révolution française (Vizille)", article: "Musée de la Révolution française", lat: 45.0755, lon: 5.7731, source: "isere", ids: ["392906"] },
  { name: "Musée de Saint-Antoine-l'Abbaye", article: "Abbaye de Saint-Antoine", lat: 45.176, lon: 5.2172, source: "isere", ids: ["134787"] },
  { name: "Musée Arcabas en Chartreuse", article: "Musée Arcabas en Chartreuse", lat: 45.3231, lon: 5.8064, source: "isere", ids: ["201270"] },
  { name: "Musée Hector-Berlioz", article: "Musée Hector-Berlioz", lat: 45.3933, lon: 5.2611, source: "isere", ids: ["113920"] },
  { name: "Mont-Saint-Michel", article: "Mont Saint-Michel", lat: 48.636, lon: -1.5115, source: "insee", ids: ["50"] },
  { name: "Château de Chambord", article: "Château de Chambord", lat: 47.6161, lon: 1.5172, source: "insee", ids: ["41"] },
  { name: "Cité de Carcassonne", article: "Cité de Carcassonne", lat: 43.2067, lon: 2.3636, source: "insee", ids: ["11"] },
  { name: "Pont du Gard", article: "Pont du Gard", lat: 43.9472, lon: 4.5356, source: "insee", ids: ["30"] },
];
