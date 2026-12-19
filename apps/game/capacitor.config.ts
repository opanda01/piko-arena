import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.pikoarena.game",
  appName: "Piko Arena",
  webDir: "dist",
  server: {
    androidScheme: "https",
    iosScheme: "capacitor",
  },
  plugins: {
    Preferences: {
      group: "com.pikoarena.game.auth",
    },
  },
};

export default config;
