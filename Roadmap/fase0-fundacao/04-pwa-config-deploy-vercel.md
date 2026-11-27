# Fase 0.4 — PWA Config & Deploy Vercel

> **Tempo Estimado:** 1 hora | **Dependência:** Fase 0.3 (Supabase conectado)

---

## 🎯 Objetivo Claro
App exportado como **PWA Estática** (`expo export -p web`), configurada com `expo-pwa` (Manifest, Service Worker, Ícones, Splash Screen), deploy automático no **Vercel** (Git Push → Produção), instalável no Chrome Mobile ("Adicionar à tela inicial") e **funcionando offline (Cache First)**.

---

## 🛠️ Passos de Execução (Checklist Técnico)

- [ ] **1. Instale `expo-pwa` e Gerador de Assets**
    ```bash
    npx expo install expo-pwa
    npm install -D pwa-asset-generator
    ```

- [ ] **2. Crie Assets Base (Ícone 1024x1024 + Splash 2048x2048)**
    - Coloque `icon.png` (1024x1024, fundo transparente ou cor sólida `#0B1220`) em `assets/icon.png`.
    - Coloque `splash.png` (2048x2048, logo centralizado, fundo `#0B1220`) em `assets/splash.png`.
    - *Dica: Use Figma/Canva. Fundo escuro combina com tema.*

- [ ] **3. Gere Assets PWA (Ícones Maskable, Apple Touch, Splash Screens)**
    ```bash
    # Gera TUDO em assets/ (ícones 48..512, maskable, apple, splashes iOS/Android)
    npx pwa-asset-generator assets/icon.png assets/ --icon-only --background "#0B1220" --theme-color "#1E3A8A" --manifest assets/manifest.webmanifest
    npx pwa-asset-generator assets/splash.png assets/ --splash-only --background "#0B1220" --manifest assets/manifest.webmanifest
    # O manifest.webmanifest será atualizado/criado automaticamente
    ```

- [ ] **4. Configure `app.config.js` para PWA (`expo-pwa` plugin)**
    ```javascript
    // Adicione/Atualize no plugins array do export default
    plugins: [
      "expo-router",
      "expo-font",
      ["expo-splash-screen", { "backgroundColor": "#0B1220", "image": "./assets/splash.png" }],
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
              // pwa-asset-generator preenche isso no manifest.webmanifest, 
              // mas expo-pwa lê do manifest.webmanifest se existir.
            ]
          },
          "workbox": {
            "maximumFileSizeToCacheInBytes": 5 * 1024 * 1024, // 5MB
            "cleanupOutdatedCaches": true,
            "runtimeCaching": [
              {
                "urlPattern": ({ url }) => url.origin === 'https://SEU_PROJECT_ID.supabase.co',
                "handler": "NetworkFirst",
                "options": { "cacheName": "supabase-api", "expiration": { "maxEntries": 100, "maxAgeSeconds": 60 * 60 * 24 } }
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
    ```

- [ ] **5. Crie/Valide `public/manifest.webmanifest` (Opcional, expo-pwa gera no export)**
    *O `pwa-asset-generator` já criou/atualizou `assets/manifest.webmanifest`. O `expo-pwa` copia para `web-build/manifest.webmanifest` no export.*

- [ ] **6. Ajuste `metro.config.js` para Web (Já feito na 0.2, valide)**
    ```javascript
    // metro.config.js
    const { getDefaultConfig } = require('expo/metro-config');
    const { withNativeWind } = require('nativewind/metro');
    const config = getDefaultConfig(__dirname);
    // Importante para PWA: output static
    config.web = { output: 'static' }; 
    module.exports = withNativeWind(config, { input: './app/global.css' });
    ```

- [ ] **7. Build Local de Teste (Gera `dist/` ou `web-build/`)**
    ```bash
    npx expo export -p web
    # Saída em dist/ (Expo SDK 51+) ou web-build/ (antigo). Verifique pasta.
    # Teste local: npx serve dist (ou web-build)
    ```

- [ ] **8. Deploy no Vercel (Conecte Repo GitHub)**
    1.  Acesse [vercel.com](https://vercel.com) > Add New Project > Import `manutcar`.
    2.  **Framework Preset:** `Other` (ou `Expo` se detectar).
    3.  **Build Command:** `npx expo export -p web` (Vercel roda `npm run build` por padrão, adicione script `"build": "expo export -p web"` no `package.json`).
    4.  **Output Directory:** `dist` (SDK 51+) ou `web-build`.
    5.  **Environment Variables:** Adicione `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` (mesmas do `.env`).
    6.  **Deploy.**

- [ ] **9. Configure Domínio Customizado (Opcional mas recomendado)**
    - `manutcar.app` (Produção)
    - `app.manutcar.app` (PWA Alias)
    - DNS: `CNAME` -> `cname.vercel-dns.com`.

- [ ] **10. Valide PWA no Chrome DevTools (Lighthouse)**
    - Abra `https://manutcar.app` (ou preview Vercel).
    - F12 > Lighthouse > **Progressive Web App** > Analyze.
    - **Meta:** Score **100/100** (Installable, Service Worker, Manifest, Icons, Splash).

- [ ] **11. Commit & Push (Dispara Deploy Vercel Automático)**
    ```bash
    # Adicione script build no package.json se não existir
    # "build": "expo export -p web"
    git add assets/ app.config.js metro.config.js package.json
    git commit -m "feat(fase0): pwa config expo-pwa, assets, vercel deploy config, workbox offline cache"
    git push
    ```

---

## ✅ Critério de Aceite (Teste Manual no Celular)
1.  Abra **Chrome no Android** (ou Safari no iOS) em `https://manutcar.app` (ou URL Preview Vercel).
2.  Menu (3 pontinhos) > **"Adicionar à tela inicial"** (ou "Instalar App").
3.  Confirme. Ícone **ManutCar** aparece na gaveta de apps / Home Screen.
4.  Abra o **ícone nativo** (não o browser).
5.  **Teste Offline:** Ative **Modo Avião** 📴. Abra o app pelo ícone.
6.  **Esperado:** Tela carrega **instantaneamente** (Service Worker Cache First), mostra a UI (Home), **sem erro "Você está offline" do browser**.
7.  Console (Remote Debug `chrome://inspect`): `Workbox: precaching manifest...` / `caching index.html`.

---

## 🚨 Riscos / Pegadinhas Conhecidas
- **`expo export -p web` Output Dir:** No SDK 51+, é `dist/`. No SDK 50-, era `web-build/`. Verifique `package.json` script `build` e config Vercel.
- **Workbox `NetworkFirst` para Supabase:** Permite funcionar offline (lê cache) mas sincroniza quando online. `CacheFirst` para assets estáticos (JS, CSS, Fontes, Imagens).
- **`manifest.webmanifest` vs `manifest.json`:** PWA exige `.webmanifest` ou `.json` com `Content-Type: application/manifest+json`. Vercel/Expo servem correto.
- **Ícones Maskable:** Android 13+ exige ícone "maskable" (área segura 40% centro). `pwa-asset-generator --icon-only --maskable` gera.
- **Splash Screen Web:** `expo-pwa` gera `apple-splash-*` para iOS PWA (fullscreen). Teste no iOS Safari > Compartilhar > Adicionar à Tela Inicial.

---

## 📚 Referências / Docs Oficiais
- [Expo PWA Docs](https://docs.expo.dev/guides/pwa/)
- [Workbox Runtime Caching](https://developer.chrome.com/docs/workbox/caching-strategies-overview/)
- [Vercel Expo Deploy](https://vercel.com/guides/deploying-expo-with-vercel)
- [PWA Asset Generator](https://github.com/onderceylan/pwa-asset-generator)
- [Lighthouse PWA Checklist](https://web.dev/pwa-checklist/)
