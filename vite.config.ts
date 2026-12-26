import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import packageInfo from "./package.json" with { type: "json" };
const { version } = packageInfo;

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Keep the reviewed catalogue cacheable when only the training UI changes.
  environments: {
    client: {
      build: {
        rolldownOptions: { output: { codeSplitting: { groups: [
          { name: "exercise-data", test: /[/\\]src[/\\]data[/\\](?:exerciseCatalog\.generated|guideAssets|contentReviews\.generated)/ },
        ] } } },
      },
    },
  },
  plugins: [react(), cloudflare(), {
    name: "release-version",
    generateBundle() { this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version }) }); },
    configureServer(server) { server.middlewares.use("/version.json", (_req, res) => { res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify({ version })); }); },
  }],
});
