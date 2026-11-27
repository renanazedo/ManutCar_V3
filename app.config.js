export default ({ config }) => ({
  ...config,
  name: "ManutCar",
  slug: "manutcar",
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
          "start_url": "/",
          "icons": [
            {
              "src": "/icons/icon-72x72.png",
              "sizes": "72x72",
              "type": "image/png",
              "purpose": "any maskable"
            },
            {
              "src": "/icons/icon-96x96.png",
              "sizes": "96x96",
              "type": "image/png",
              "purpose": "any maskable"
            },
            {
              "src": "/icons/icon-128x128.png",
              "sizes": "128x128",
              "type": "image/png",
              "purpose": "any maskable"
            },
            {
              "src": "/icons/icon-144x144.png",
              "sizes": "144x144",
              "type": "image/png",
              "purpose": "any maskable"
            },
            {
              "src": "/icons/icon-152x152.png",
              "sizes": "152x152",
              "type": "image/png",
              "purpose": "any maskable"
            },
            {
              "src": "/icons/icon-192x192.png",
              "sizes": "192x192",
              "type": "image/png",
              "purpose": "any maskable"
            },
            {
              "src": "/icons/icon-384x384.png",
              "sizes": "384x384",
              "type": "image/png",
              "purpose": "any maskable"
            },
            {
              "src": "/icons/icon-512x512.png",
              "sizes": "512x512",
              "type": "image/png",
              "purpose": "any maskable"
            }
          ],
          "splash_pages": [
            {
              "src": "/splash/splash-640x1136.png",
              "media": "(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2)"
            },
            {
              "src": "/splash/splash-750x1334.png",
              "media": "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2)"
            },
            {
              "src": "/splash/splash-828x1792.png",
              "media": "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2)"
            },
            {
              "src": "/splash/splash-1125x2436.png",
              "media": "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3)"
            },
            {
              "src": "/splash/splash-1242x2208.png",
              "media": "(device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3)"
            },
            {
              "src": "/splash/splash-1242x2688.png",
              "media": "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3)"
            },
            {
              "src": "/splash/splash-1536x2048.png",
              "media": "(device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2)"
            },
            {
              "src": "/splash/splash-1668x2224.png",
              "media": "(device-width: 834px) and (device-height: 1112px) and (-webkit-device-pixel-ratio: 2)"
            },
            {
              "src": "/splash/splash-1668x2388.png",
              "media": "(device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2)"
            },
            {
              "src": "/splash/splash-2048x2732.png",
              "media": "(device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2)"
            }
          ]
        },
        "workbox": {
          "maximumFileSizeToCacheInBytes": 5 * 1024 * 1024,
          "cleanupOutdatedCaches": true,
          "runtimeCaching": [
            {
              "urlPattern": ({ url }) => url.origin === 'https://SEU_PROJECT_ID.supabase.co',
              "handler": "NetworkFirst",
              "options": {
                "cacheName": "supabase-api",
                "expiration": {
                  "maxEntries": 100,
                  "maxAgeSeconds": 60 * 60 * 24
                },
                "networkTimeoutSeconds": 10
              }
            },
            {
              "urlPattern": ({ url }) => url.pathname.startsWith('/_expo/'),
              "handler": "CacheFirst",
              "options": {
                "cacheName": "expo-assets"
              }
            },
            {
              "urlPattern": ({ url }) => url.pathname.match(/\.(?:png|jpg|jpeg|svg|gif|webp|woff2?|ttf)$/),
              "handler": "CacheFirst",
              "options": {
                "cacheName": "static-assets",
                "expiration": {
                  "maxEntries": 200,
                  "maxAgeSeconds": 60 * 60 * 24 * 30
                }
              }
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
