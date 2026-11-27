# Fase 0.5 — Teste Real Offline-First (Validação Final Fase 0)

> **Tempo Estimado:** 30 min | **Dependência:** Fase 0.4 (PWA Deployada + Build Preview Mobile)

---

## 🎯 Objetivo Claro
**Prova de Conceito Definitiva:** O app instalado (PWA no Android/iOS **OU** Build Preview `eas build -p android/ios --profile preview`) abre **100% funcional (UI, Navegação, Estilos)** em **Modo Avião**, sem erros de rede no console. Valida a promessa #1 do ManutCar: **Offline-First Real**.

---

## 🛠️ Passos de Execução (Checklist Técnico)

- [ ] **1. Gere Build Preview Mobile (Recomendado para teste real nativo)**
    ```bash
    # Requer EAS CLI logado e eas.json configurado (Fase 0.1)
    eas build -p android --profile preview --non-interactive
    # Ou iOS (precisa certificado/perfil provisioning configurado no EAS)
    # eas build -p ios --profile preview --non-interactive
    ```
    *Baixe o `.apk` (Android) ou `.ipa` (iOS via TestFlight) no link do Expo Dashboard.*

- [ ] **2. Instale no Celular Físico (Não Emulador)**
    - **Android:** Transfira `.apk` (WhatsApp Web, Drive, cabo USB) > Instale (Permita "Instalar apps desconhecidos").
    - **iOS:** Via TestFlight (Convite email) ou cabo (Xcode/Configurator).
    - **PWA Alternativa:** Se não quiser build nativo ainda, use o ícone instalado na Fase 0.4 (Chrome > Adicionar à tela inicial).

- [ ] **3. Abra o App Online (Primeira vez - Hydration)**
    - Abra o app. Logue se tiver auth (Fase 2) ou veja Home (Fase 0).
    - **Importante:** Navegue por todas as telas existentes (`/`, `/dashboard` mock). Isso popula o **Cache do Service Worker (PWA)** ou **Bundle Nativo (Build)**.
    - Feche o app completamente (Swipe up para matar processo).

- [ ] **4. ATIVE MODO AVIÃO 📴 (WiFi OFF + Dados OFF)**
    - Confirme: Navegador não carrega `google.com`.

- [ ] **5. Abra o App pelo Ícone (Frio - Cold Start)**
    - Toque no ícone **ManutCar** na Home Screen / Gaveta.

- [ ] **6. Valide Checklist Offline**
    - [ ] **Splash Screen** aparece (Nativo: `expo-splash-screen` | PWA: `apple-splash` / Manifest `background_color`).
    - [ ] **Home Carrega** instantaneamente (< 1s). Sem "T-Rex" / "Sem conexão" / Tela branca.
    - [ ] **Estilos NativeWind/Tailwind** aplicados (Cores, Fontes Inter, Espaçamentos, Bordas).
    - [ ] **Navegação (Expo Router)** funciona: Botão "Ir para Dashboard" → Transição suave → Tela Dashboard Mock carrega.
    - [ ] **Console Remoto (Opcional mas Pro):**
        - Android: `chrome://inspect` > Inspect > Console.
        - iOS: Safari > Develop > Seu iPhone > ManutCar > Console.
        - **Zero erros de `net::ERR_INTERNET_DISCONNECTED` ou `Failed to fetch` para assets locais (JS, CSS, Fontes, Imagens).**
        - Erros de **API Supabase (NetworkFirst)** são **esperados e OK** (ex: `getSession` falha offline). *A UI não deve travar por isso.*

- [ ] **7. Teste Persistência (Reabrir)**
    - Mate o app (Swipe up).
    - Reabra em Modo Avião.
    - **Estado mantido?** (Se logado, sessão persiste via `AsyncStorage`/`SecureStore` - testado na Fase 2).

---

## ✅ Critério de Aceite (Definition of Done - Fase 0 COMPLETA)
> **Você segura o celular na mão, sem internet, abre o ManutCar, vê sua tela bonita com seu nome/logo, navega, e pensa: "Caramba, isso é rápido e funciona mesmo offline".**

**Checklist Final:**
- [ ] Repo GitHub + CI/CD (GitHub Actions → EAS Build) **Funcionando**.
- [ ] Expo Router v3 + NativeWind v4 + TypeScript Strict **Rodando**.
- [ ] Supabase Project + Auth Providers + Client Lib **Conectado**.
- [ ] PWA Config (`expo-pwa`) + Assets + Workbox (Cache First Assets, NetworkFirst API) **Deploy Vercel**.
- [ ] **Teste Real Offline (Modo Avião) APROVADO** (Build Nativo OU PWA Instalada).

---

## 🚨 Riscos / Pegadinhas Conhecidas
- **Expo Go NÃO é Offline-First:** Ele baixa JS bundle do Metro Server. **Teste OFFLINE só vale com Build Preview (`eas build --profile preview`) ou PWA Instalada.**
- **PWA no iOS (Safari):** `Service Worker` support é bom (iOS 16.4+), mas "Adicionar à Tela Inicial" esconde barra de endereço. `localStorage`/`IndexedDB` persistem. `expo-secure-store` **não existe no Web** (usa `localStorage` fallback - ok).
- **Fonts Offline:** `expo-font` carrega fontes no build nativo (embutidas). No PWA, `Workbox` deve cachear `.ttf`/`.woff2` (config `runtimeCaching` ou `maximumFileSizeToCacheInBytes`).
- **Imagens Remotas:** `Image` com `source={{ uri: 'https://...' }}` **falha offline**. Use `require('./assets/img.png')` (bundled) ou `expo-image` com cache policy. Na Fase 0, use apenas assets locais.

---

## 📚 Referências / Docs Oficiais
- [Expo Offline Support](https://docs.expo.dev/guides/offline-support/)
- [Workbox Offline Strategies](https://developer.chrome.com/docs/workbox/offline/)
- [EAS Build Preview Distribution](https://docs.expo.dev/build/internal-distribution/)
- [PWA on iOS Limitations](https://developer.apple.com/documentation/webkit/supporting-web-content-in-your-app/adding-a-web-app-to-the-home-screen)

---

## 🎉 Próximo Passo Imediato
> **Fase 0 Concluída. Commit final: `git commit -m "chore(fase0): offline-first validated, ready for fase1 core offline"`**
>
> **Iniciar Fase 1:** `Roadmap/fase1-core-offline/01-watermelondb-schema-setup.md` → Banco SQLite Local Robusto (WatermelonDB + LokiJS).
