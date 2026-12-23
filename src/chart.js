/** « 12 % au-dessus de la moyenne » */
export function describeRatio(ratio) {
  if (ratio == null) return "données incomplètes (station en travaux ou perturbée)";
  if (ratio === 0) return "fermé ou presque";
  const percent = Math.round((ratio - 1) * 100);
  if (percent === 0) return "dans la moyenne";
  return `${Math.abs(percent)} % ${percent > 0 ? "au-dessus" : "au-dessous"} de la moyenne`;
}

/**
 * Une barre par mois ou par jour, les plus calmes en couleur.
 * @param name (index, style) => nom du mois ou du jour
 * @param closed index du jour de fermeture, s'il y en a un
 */
export function barChart({ title, advice, ratios, calm, name, closed }) {
  const describe = (i) => `${name(i, "long")} : ${i === closed ? "fermé" : describeRatio(ratios[i])}`;
  const root = document.createElement("section");
  root.className = "chart";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const text = document.createElement("p");
  text.textContent = advice;

  const figure = document.createElement("figure");
  const bars = document.createElement("div");
  bars.className = "bars";
  bars.setAttribute("role", "img");
  bars.setAttribute("aria-label", ratios.map((_, i) => describe(i)).join(", "));
  const caption = document.createElement("figcaption");
  const reset = () => (caption.textContent = "Touchez ou survolez une barre.");
  const max = Math.max(...ratios);
  ratios.forEach((ratio, i) => {
    const missing = !ratio || i === closed;
    const column = document.createElement("div");
    const bar = document.createElement("span");
    bar.className = `bar${calm.includes(i) ? " calm" : ""}${missing ? " missing" : ""}`;
    bar.style.height = `${missing ? 40 : (ratio / max) * 40}px`;
    column.append(bar, name(i, "narrow"));
    column.addEventListener("pointerenter", () => (caption.textContent = describe(i)));
    bars.append(column);
  });
  bars.addEventListener("pointerleave", reset);
  reset();

  figure.append(bars, caption);
  root.append(heading, text, figure);
  return root;
}
