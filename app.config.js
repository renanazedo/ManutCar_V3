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
    ],
    [
      "expo-pwa",
      {
        "manifest": {
          "name": "ManutCar - Controle de Veículos",
          "short_name": "ManutCar",
          "description": "Abastecimento, Manutenção e Documentos Offline-First",
          "theme_color": "#1E3A8A",
          "background_color": "#0B1220",
          "display": "standalone",
          "orientation": "portrait-primary",
          "scope": "/",
          "start_url": "/"
        },
        "workbox": {
          "maximumFileSizeToCacheInBytes": 5 * 1024 * 1024,
          "cleanupOutdatedCaches": true,
          "runtimeCaching": [
            {
              "urlPattern": ({ url }) => url.origin === process.env.EXPO_PUBLIC_SUPABASE_URL,
              "handler": "NetworkFirst",
              "options": { "cacheName": "supabase-api", "expiration": { "maxEntries": 100, "maxAgeSeconds": 86400 } }
            },
            {
              "urlPattern": ({ url }) => url.pathname.startsWith('/_expo/'),
              "handler": "CacheFirst",
              "options": { "cacheName": "expo-assets" }
            }
          ]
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
