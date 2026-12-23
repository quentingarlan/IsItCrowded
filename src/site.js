// Page d'un site : tout est déjà dans le HTML, seule la photo est chargée ici.
import "./style.css";
import { fetchPhotos } from "./photos.js";

const figure = document.querySelector(".photo[data-article]");
if (figure) {
  const { article, name } = figure.dataset;
  try {
    const photo = (await fetchPhotos([article])).get(article);
    if (photo) {
      const image = document.createElement("img");
      image.alt = name;
      image.addEventListener("error", () => figure.remove());
      image.src = photo.src;
      const credit = document.createElement("a");
      credit.href = photo.page;
      credit.rel = "noopener";
      credit.textContent = "Photo : auteur et licence";
      const caption = document.createElement("figcaption");
      caption.append(credit);
      figure.append(image, caption);
      figure.hidden = false;
    }
  } catch (error) {
    console.warn("Photo indisponible :", error);
  }
}
