import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { renderIndex, renderPage, renderSitemap } from "./src/page.js";
import { pathOf, places } from "./src/places.js";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const attendance = JSON.parse(read("./src/attendance.json"));

function fill(template, place) {
  const { head, body } = renderPage(place, attendance);
  return template.replace("<!--head-->", () => head).replace("<!--body-->", () => body);
}

/** site.html est un modèle : une page par site en sort, avec le sitemap. */
const sitePages = {
  name: "site-pages",
  enforce: "post",
  transformIndexHtml: (html) => html.replace("<!--sites-->", renderIndex),
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const path = req.url.split("?")[0];
      const place = places.find((p) => pathOf(p) === path);
      if (!place) return next();
      try {
        const html = await server.transformIndexHtml(path, fill(read("./site.html"), place));
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(html);
      } catch (error) {
        next(error);
      }
    });
  },
  generateBundle(_, bundle) {
    const template = bundle["site.html"]?.source;
    if (!template) this.error("site.html absent du build");
    for (const place of places) this.emitFile({ type: "asset", fileName: pathOf(place).slice(1), source: fill(String(template), place) });
    this.emitFile({ type: "asset", fileName: "sitemap.xml", source: renderSitemap() });
    delete bundle["site.html"];
  },
};

export default defineConfig({
  plugins: [sitePages],
  build: { rollupOptions: { input: ["index.html", "site.html"] } },
});
