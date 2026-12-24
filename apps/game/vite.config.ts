import { defineConfig, type Plugin } from "vite";
import fs from "node:fs";
import path from "node:path";
import pkg from "./package.json" with { type: "json" };

const rootDir = import.meta.dirname;

/** The local 3D-reconstruction renders live under public/ but the game never loads them. */
function omitMultiviewRenders(): Plugin {
  let outDir = "";
  return {
    name: "omit-multiview-renders",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      fs.rmSync(path.join(outDir, "assets/units/multiview"), { recursive: true, force: true });
    },
  };
}

export default defineConfig({
  plugins: [omitMultiviewRenders()],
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
