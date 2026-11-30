import { defineConfig } from "vite";

// Builds the extension as a single ES module: src/st/index.ts -> index.js + style.css
// in the repository root, where SillyTavern loads them (see manifest.json).
export default defineConfig({
  publicDir: false,
  build: {
    outDir: ".",
    emptyOutDir: false,
    minify: false,
    lib: {
      entry: "src/st/index.ts",
      formats: ["es"],
      fileName: () => "index.js",
      cssFileName: "style",
    },
  },
});
