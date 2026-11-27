module.exports = ({ config }) => ({
  ...config,
  name: "ManutCar",
  slug: "manutcar-v3",
  owner: "manutcarv3s-team",
  scheme: "manutcar",
  extra: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    eas: {
      projectId: process.env.EAS_PROJECT_ID || "2913b767-c9b9-4e95-8a9e-30b8bb0dfd99"
    }
  },
  plugins: [
    "expo-router",
    "expo-font",
    [
      "expo-splash-screen",
      {
        "backgroundColor": "#0B1220",
        "image": "./assets/splash.png",
        "resizeMode": "contain",
        "dark": {
          "backgroundColor": "#0B1220"
        }
      }
    ]
  ],
  ios: {
    bundleIdentifier: "com.seudominio.manutcar",
    supportsTablet: true
  },
  android: {
    package: "com.seudominio.manutcar",
    adaptiveIcon: {
      "foregroundImage": "./assets/adaptive-icon.png",
      "backgroundColor": "#0B1220"
    }
  },
  web: {
    bundler: "metro",
    output: "static"
  }
});
