import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/widget.ts",
      name: "ThemisWidget",
      formats: ["iife"],
      fileName: () => "widget.js",
    },
    outDir: "dist",
    emptyOutDir: true,
    minify: true,
    target: "es2020",
  },
  server: {
    port: 3200,
    open: "/demo/index.html",
  },
});
