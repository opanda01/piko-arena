import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.pikoarena.game",
  appName: "Piko Arena",
  webDir: "dist",
  // Behind the page until it is drawn; same colour as @color/launch on Android
  backgroundColor: "#1f4f94",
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
