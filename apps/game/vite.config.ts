import { defineConfig } from "vite";
import path from "node:path";
import pkg from "./package.json" with { type: "json" };

const rootDir = import.meta.dirname;

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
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
