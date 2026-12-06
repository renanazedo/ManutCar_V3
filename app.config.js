module.exports = ({ config }) => ({
  ...config,
  name: "ManutCar",
  slug: "manutcar-v3",
  scheme: "manutcar",
  icon: "./assets/icon.png",
  extra: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    feedbackUrl: process.env.EXPO_PUBLIC_FEEDBACK_URL,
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
      "backgroundColor": "#0F172A"
    },
    userInterfaceStyle: "light"
  },
  web: {
    bundler: "metro",
    output: "single",
    favicon: "./assets/favicon.png",
    manifest: {
      name: "ManutCar - Controle de Veículos",
      short_name: "ManutCar",
      description: "Abastecimento, Manutenção e Documentos Offline-First",
      theme_color: "#0F172A",
      background_color: "#0F172A",
      display: "standalone",
      orientation: "portrait-primary",
      scope: "/",
      start_url: "/",
      icons: [
        {
          src: "/favicon.svg",
          sizes: "any",
          type: "image/svg+xml",
          purpose: "any"
        },
        {
          src: "/icon-192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "any maskable"
        },
        {
          src: "/icon-512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "any maskable"
        }
      ]
    },
    workbox: {
      maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      runtimeCaching: [
        {
          urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
          handler: "NetworkFirst",
          options: { cacheName: "supabase-api", expiration: { maxEntries: 100, maxAgeSeconds: 86400 } }
        },
        {
          urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|woff2?|ttf|eot)$/i,
          handler: "CacheFirst",
          options: { cacheName: "expo-assets" }
        }
      ]
    }
  }
});
