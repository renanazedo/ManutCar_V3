# Fase 0.3 — Supabase Project & Auth Setup

> **Tempo Estimado:** 45-60 min | **Dependência:** Fase 0.2 (App rodando com NativeWind)

---

## 🎯 Objetivo Claro
Projeto **Supabase** criado, **Auth habilitado** (Email/Senha, Google, Apple), chaves (`ANON_KEY`, `URL`) seguras no app via **Expo Constants / `.env`**, cliente Supabase inicializado (`lib/supabase.ts`) e teste de conexão/log no console.

---

## 🛠️ Passos de Execução (Checklist Técnico)

- [ ] **1. Crie Projeto no Painel Supabase (supabase.com)**
    - Nome: `manutcar-prod` (ou `manutcar-dev`).
    - Região: **South America (São Paulo)** — *Latência crítica para BR*.
    - Senha do DB: **Gere forte (guarde no 1Password/Bitwarden)**.
    - Plano: **Free Tier** (500MB DB, 50k MAU, 2GB Bandwidth).

- [ ] **2. Habilite Provedores de Auth (Authentication > Providers)**
    - [ ] **Email** (Confirm email: **OFF** para dev local, **ON** para prod).
    - [ ] **Google** (Configure OAuth Consent Screen no Google Cloud -> Client ID/Secret).
    - [ ] **Apple** (Configure Services ID / Key no Apple Developer -> Client ID/Secret/Key ID/Team ID).
    - *Dica: Deixe Google/Apple para depois se travar. Email/Senha basta para Fase 0-1.*

- [ ] **3. Configure URLs de Redirect (Authentication > URL Configuration)**
    - **Site URL:** `http://localhost:8081` (Dev Web) / `https://seu-app.vercel.app` (Prod Web)
    - **Redirect URLs (Additional):**
      - `manutcar://auth/callback` (Deep Link Mobile - Scheme definido no `app.json`)
      - `http://localhost:8081/auth/callback` (Web Dev)
      - `https://seu-app.vercel.app/auth/callback` (Web Prod)

- [ ] **4. Instale Cliente Supabase + Helpers no App**
    ```bash
    npx expo install @supabase/supabase-js @react-native-async-storage/async-storage
    # AsyncStorage é obrigatório para persistir sessão no React Native
    ```

- [ ] **5. Crie `.env` (Raiz do projeto) - NÃO COMMITAR**
    ```bash
    cat > .env << 'EOF'
    EXPO_PUBLIC_SUPABASE_URL=https://SEU_PROJECT_ID.supabase.co
    EXPO_PUBLIC_SUPABASE_ANON_KEY=SUA_ANON_KEY_PUBLICA
    # EXPO_PUBLIC_ variáveis são injetadas no bundle JS (seguro para Anon Key)
    EOF
    echo ".env" >> .gitignore
    ```

- [ ] **6. Configure `app.json` / `app.config.js` para Extra/Scheme**
    ```json
    // app.config.js (Recomendado para tipagem e env)
    export default ({ config }) => ({
      ...config,
      name: "ManutCar",
      slug: "manutcar",
      scheme: "manutcar", // Para Deep Link Auth: manutcar://auth/callback
      extra: {
        supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
        supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
        eas: { projectId: "SEU_EAS_PROJECT_ID" }
      },
      plugins: [
        "expo-router",
        "expo-font",
        ["expo-splash-screen", { "backgroundColor": "#0B1220", "image": "./assets/splash.png" }]
      ],
      ios: { bundleIdentifier: "com.seudominio.manutcar", supportsTablet: true },
      android: { package: "com.seudominio.manutcar", adaptiveIcon: { "foregroundImage": "./assets/adaptive-icon.png", "backgroundColor": "#0B1220" } },
      web: { bundler: "metro", output: "static" }
    });
    ```

- [ ] **7. Crie Cliente Supabase Singleton (`lib/supabase.ts`)**
    ```bash
    mkdir -p lib
    cat > lib/supabase.ts << 'EOF'
    import { createClient } from '@supabase/supabase-js';
    import * as SecureStore from 'expo-secure-store'; // Ou AsyncStorage
    import { Platform } from 'react-native';
    import Constants from 'expo-constants';

    // Pega do app.config.js extra (funciona nativo + web)
    const supabaseUrl = Constants.expoConfig?.extra?.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = Constants.expoConfig?.extra?.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Supabase URL/Anon Key missing. Check app.config.js extra or .env');
    }

    // Storage Adapter para React Native (AsyncStorage/SecureStore)
    const storageAdapter = {
      getItem: (key: string) => {
        if (Platform.OS === 'web') return Promise.resolve(localStorage.getItem(key));
        return SecureStore.getItemAsync(key);
      },
      setItem: (key: string, value: string) => {
        if (Platform.OS === 'web') return Promise.resolve(localStorage.setItem(key, value));
        return SecureStore.setItemAsync(key, value);
      },
      removeItem: (key: string) => {
        if (Platform.OS === 'web') return Promise.resolve(localStorage.removeItem(key));
        return SecureStore.deleteItemAsync(key);
      },
    };

    export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: storageAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web', // Só web usa URL para callback
      },
    });

    // Helper para debug
    export const getSession = async () => {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) console.error('[Supabase] GetSession Error:', error.message);
      else console.log('[Supabase] Session:', session?.user?.email ?? 'None');
      return session;
    };
    EOF
    ```

- [ ] **8. Teste Conexão no `app/index.tsx` (Log no Console)**
    ```tsx
    // Adicione no topo do componente Home
    import { useEffect } from 'react';
    import { supabase, getSession } from '@/lib/supabase';

    export default function Home() {
      useEffect(() => {
        getSession(); // Loga sessão atual (null se não logado)
        // Teste de conectividade DB (opcional, precisa tabela 'test' ou auth)
        supabase.from('vehicles').select('count', { count: 'exact', head: true })
          .then(({ count, error }) => console.log('[Supabase] DB Connect Test:', count, error?.message));
      }, []);
      // ... resto do JSX
    }
    ```

- [ ] **9. Instale `expo-secure-store` (Usado no Adapter)**
    ```bash
    npx expo install expo-secure-store
    ```

- [ ] **10. Commit & Push**
    ```bash
    git add .gitignore lib/supabase.ts app.config.js
    git commit -m "feat(fase0): supabase client setup, auth config, env vars, secure storage adapter"
    git push
    ```

---

## ✅ Critério de Aceite (Teste Manual)
1.  `npm start` → Abre no Celular (Expo Go / Dev Build) e Web.
2.  Abra **Console do Metro (Terminal)** ou **React Native Debugger / Flipper**.
3.  **Esperado:**
    ```
    [Supabase] Session: None
    [Supabase] DB Connect Test: null "relation \"public.vehicles\" does not exist" 
    // O erro 404/relation not found PROVA que a conexão HTTP/PostgREST funcionou! 
    // (Tabela vehicles será criada na Fase 1).
    ```
4.  No Painel Supabase > Authentication > Users: Lista vazia (pronto para signups).

---

## 🚨 Riscos / Pegadinhas Conhecidas
- **`expo-constants`:** No **Expo Go**, `Constants.expoConfig.extra` funciona. Em **Builds EAS (Preview/Prod)**, funciona. Em **Web (Vercel)**, `process.env` é injetado no build. O fallback `?? process.env` cobre todos.
- **Storage Adapter:** `expo-secure-store` **não funciona no Web**. O `if (Platform.OS === 'web')` usando `localStorage` é **obrigatório**.
- **Deep Link Scheme:** `scheme: "manutcar"` no `app.config.js` + `manutcar://auth/callback` no Supabase Redirect URLs. Teste `npx uri-scheme add manutcar` se usar `expo-dev-client`.
- **RLS (Row Level Security):** Por padrão **ativado** nas tabelas novas. Na Fase 1 (WatermelonDB local), não usamos tabelas Postgres diretamente. Na Fase 2 (Sync), precisaremos de Policies `user_id = auth.uid()`.

---

## 📚 Referências / Docs Oficiais
- [Supabase JS Client v2](https://supabase.com/docs/reference/javascript/installing)
- [Supabase Auth React Native (Expo)](https://supabase.com/docs/guides/auth/auth-helpers/expo)
- [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)
- [Handling Deep Links (Expo Router)](https://docs.expo.dev/router/reference/linking/)
