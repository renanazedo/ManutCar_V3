module.exports = ({ config }) => ({
  ...config,
  name: "ManutCar",
  slug: "manutcar-v3",
  scheme: "manutcar",
  extra: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    eas: {
      projectId: process.env.EAS_PROJECT_ID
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
    supportsTablet: true,
    userInterfaceStyle: "light"
  },
  android: {
    package: "com.seudominio.manutcar",
    adaptiveIcon: {
      "foregroundImage": "./assets/adaptive-icon.png",
      "backgroundColor": "#0B1220"
    },
    userInterfaceStyle: "light"
  },
  web: {
    bundler: "metro",
    output: "single"
  }
});
