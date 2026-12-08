import path from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset URLs so loadFile() works (absolute /assets/... resolves off the disk root).
  base: "./",
  root: path.resolve(__dirname, "src/renderer"),
  build: {
    outDir: path.resolve(__dirname, "dist/renderer"),
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, "src/renderer/index.html"),
    },
  },
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "src/shared"),
      "@webamp": path.resolve(__dirname, "src/webamp"),
    },
  },
});