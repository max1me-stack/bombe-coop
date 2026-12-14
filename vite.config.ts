/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Chemins relatifs : le site fonctionne sur n'importe quel hébergement statique.
  base: "./",
  plugins: [react()],
  // Three.js alone is ~1 MB; it is lazy-loaded for the Defuser only.
  build: { chunkSizeWarningLimit: 1500 },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
