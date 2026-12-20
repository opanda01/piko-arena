import { defineConfig } from "vite";
import path from "node:path";

const rootDir = import.meta.dirname;

export default defineConfig({
  resolve: {
    alias: {
      "@data": path.resolve(rootDir, "../../data"),
    },
  },
  build: {
    chunkSizeWarningLimit: 1600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "vendor-phaser", test: /[\\/]node_modules[\\/]phaser[\\/]/ },
            { name: "vendor-three", test: /[\\/]node_modules[\\/]three[\\/]/ },
            { name: "vendor-supabase", test: /[\\/]node_modules[\\/]@supabase[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    fs: {
      allow: [path.resolve(rootDir, "../..")],
    },
  },
});
