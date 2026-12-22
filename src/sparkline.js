const NS = "http://www.w3.org/2000/svg";
const W = 240;
const H = 64;
const PAD = 6;

function svg(tag, attrs) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

const dayFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
export const formatDay = (date) => dayFormat.format(new Date(date));

/** Courbe annuelle, une valeur par semaine ; pointillés = niveau habituel (ratio 1). */
export function sparkline(series) {
  const times = series.map((p) => Date.parse(p.date));
  const [first, last] = [times[0], times.at(-1)];
  const max = Math.max(1, ...series.map((p) => p.ratio));
  const x = (i) => PAD + ((times[i] - first) / Math.max(1, last - first)) * (W - 2 * PAD);
  const y = (ratio) => H - PAD - (ratio / max) * (H - 2 * PAD);

  const figure = document.createElement("figure");
  const chart = svg("svg", {
    viewBox: `0 0 ${W} ${H}`, role: "img",
    "aria-label": "Niveau hebdomadaire sur un an, comparé à l'habitude",
  });
  const cursor = svg("line", { y1: 0, y2: H, class: "cursor", visibility: "hidden" });
  const dot = svg("circle", { r: 4, class: "dot" });
  chart.append(
    svg("line", { x1: PAD, x2: W - PAD, y1: y(1), y2: y(1), class: "usual" }),
    svg("polyline", { points: series.map((p, i) => `${x(i)},${y(p.ratio)}`).join(" "), class: "line" }),
    cursor,
    dot,
  );
  const caption = document.createElement("figcaption");

  function show(i, hovering) {
    dot.setAttribute("cx", x(i));
    dot.setAttribute("cy", y(series[i].ratio));
    cursor.setAttribute("x1", x(i));
    cursor.setAttribute("x2", x(i));
    cursor.setAttribute("visibility", hovering ? "visible" : "hidden");
    const percent = Math.round(series[i].ratio * 100);
    caption.textContent = `7 jours au ${formatDay(series[i].date)} : ${percent} % du niveau habituel`;
  }
  chart.addEventListener("pointermove", (event) => {
    const box = chart.getBoundingClientRect();
    const position = ((event.clientX - box.left) / box.width) * W;
    let nearest = 0;
    series.forEach((_, i) => {
      if (Math.abs(x(i) - position) < Math.abs(x(nearest) - position)) nearest = i;
    });
    show(nearest, true);
  });
  chart.addEventListener("pointerleave", () => show(series.length - 1, false));
  show(series.length - 1, false);

  figure.append(chart, caption);
  return figure;
}
