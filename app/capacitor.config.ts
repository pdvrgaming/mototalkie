import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.mototalkie.intercom",
  appName: "Moto Talkie",
  webDir: "dist",
  server: {
    androidScheme: "https",
    iosScheme: "capacitor"
  },
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_stat_mototalkie",
      iconColor: "#f59e0b"
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"]
    }
  }
};

export default config;
