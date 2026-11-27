# Fase 0.2 — Expo Router v3 + NativeWind v4 Setup

> **Tempo Estimado:** 1-2 horas | **Dependência:** Fase 0.1 (Repo + CI rodando)

---

## 🎯 Objetivo Claro
Projeto rodando com **Roteamento por Arquivo (Expo Router v3)** e **Estilização Utility-First (NativeWind v4 / Tailwind CSS 3.4)**. Hot Reload funcionando no celular (Expo Go) e Web. `tailwind.config.js` configurado para `content` achar arquivos em `app/`, `components/`, `lib/`.

---

## 🛠️ Passos de Execução (Checklist Técnico)

- [ ] **1. Instale dependências do Expo Router v3 (Managed Workflow)**
    ```bash
    npx expo install expo-router@latest expo-linking@latest expo-constants@latest expo-status-bar@latest
    # Peer dependencies necessárias
    npx expo install react-native-gesture-handler@latest react-native-reanimated@latest react-native-screens@latest react-native-safe-area-context@latest
    ```

- [ ] **2. Instale NativeWind v4 (Tailwind CSS 3.4 + Compiler)**
    ```bash
    # NativeWind v4 usa Tailwind v3.4 + Lightning CSS (Rust) - Rápido!
    npm install nativewind@^4.0.0
    npm install -D tailwindcss@3.4.0
    # Inicializa tailwind.config.js
    npx tailwindcss init
    ```

- [ ] **3. Configure `tailwind.config.js` (Content paths + NativeWind Preset)**
    ```javascript
    /** @type {import('tailwindcss').Config} */
    module.exports = {
      content: [
        "./app/**/*.{js,jsx,ts,tsx}",
        "./components/**/*.{js,jsx,ts,tsx}",
        "./lib/**/*.{js,jsx,ts,tsx}",
        "./hooks/**/*.{js,jsx,ts,tsx}",
      ],
      presets: [require("nativewind/preset")], // Essencial para RN
      theme: {
        extend: {
          colors: {
            // Cores base ManutCar (Exemplo - ajustar depois no Design System)
            primary: { DEFAULT: '#1E3A8A', light: '#3B82F6', dark: '#1E40AF' }, // Azul Petróleo/Profundo
            background: '#0B1220',
            surface: '#141E3A',
            text: '#E8EAED',
            textSecondary: '#9CA3AF',
            border: '#1F2A44',
            success: '#10B981',
            warning: '#F59E0B',
            danger: '#EF4444',
          },
          fontFamily: {
            sans: ['Inter_400Regular', 'Inter_500Medium', 'Inter_600SemiBold', 'Inter_700Bold'],
          },
        },
      },
      plugins: [],
    }
    ```

- [ ] **4. Configure `global.css` (Diretivas Tailwind + NativeWind)**
    ```bash
    mkdir -p app
    cat > app/global.css << 'EOF'
    @tailwind base;
    @tailwind components;
    @tailwind utilities;

    /* NativeWind specific: reset para RN */
    @layer base {
      * { @apply box-border; }
    }
    EOF
    ```

- [ ] **5. Configure `babel.config.js` (Plugin NativeWind + Reanimated)**
    ```javascript
    module.exports = function(api) {
      api.cache(true);
      return {
        presets: ['babel-preset-expo'],
        plugins: [
          'nativewind/babel', // DEVE vir ANTES de reanimated
          ['react-native-reanimated/plugin', { globals: ['__DEV__'] }],
        ],
      };
    };
    ```

- [ ] **6. Configure `metro.config.js` (Transformer NativeWind)**
    ```javascript
    const { getDefaultConfig } = require('expo/metro-config');
    const { withNativeWind } = require('nativewind/metro');

    const config = getDefaultConfig(__dirname);
    module.exports = withNativeWind(config, { input: './app/global.css' });
    ```

- [ ] **7. Atualize `app/_layout.tsx` (Providers + Fontes + Global Styles)**
    ```tsx
    import { Stack } from 'expo-router';
    import { Providers } from 'nativewind';
    import { useFonts } from 'expo-font';
    import { SplashScreen } from 'expo-splash-screen';
    import './global.css'; // Importa CSS global

    SplashScreen.preventAutoHideAsync();

    export default function RootLayout() {
      const [fontsLoaded] = useFonts({
        'Inter_400Regular': require('@/assets/fonts/Inter_400Regular.ttf'),
        'Inter_500Medium': require('@/assets/fonts/Inter_500Medium.ttf'),
        'Inter_600SemiBold': require('@/assets/fonts/Inter_600SemiBold.ttf'),
        'Inter_700Bold': require('@/assets/fonts/Inter_700Bold.ttf'),
      });

      if (!fontsLoaded) return null;

      SplashScreen.hideAsync();

      return (
        <Providers>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'background' } }}>
            <Stack.Screen name="(auth)" options={{ presentation: 'modal' }} />
            <Stack.Screen name="(app)" />
            <Stack.Screen name="+not-found" />
          </Stack>
        </Providers>
      );
    }
    ```
    *Nota: Crie pasta `assets/fonts` e baixe fontes Inter (Google Fonts) ou use `expo-font` com `Inter_400Regular` do `@expo-google-fonts/inter`.*

- [ ] **8. Instale Fontes Inter (Expo Google Fonts)**
    ```bash
    npx expo install @expo-google-fonts/inter expo-font
    # Atualize _layout.tsx para usar useFonts do pacote se preferir, ou local assets.
    ```

- [ ] **9. Crie tela de teste com Tailwind (`app/index.tsx`)**
    ```tsx
    import { View, Text, TextInput, Button, StyleSheet } from 'react-native';
    import { useRouter } from 'expo-router';

    export default function Home() {
      const router = useRouter();
      return (
        <View className="flex-1 bg-background items-center justify-center p-4">
          <View className="w-full max-w-md bg-surface rounded-xl p-6 border border-border shadow-xl">
            <Text className="text-3xl font-bold text-text text-center mb-2">ManutCar</Text>
            <Text className="text-textSecondary text-center mb-6">Fase 0: NativeWind v4 OK</Text>

            <View className="mb-4">
              <Text className="text-sm text-textSecondary mb-1 block">Input Test (Dark Mode Ready)</Text>
              <TextInput
                className="w-full bg-background border border-border rounded-lg px-4 py-3 text-text placeholder:text-textSecondary focus:border-primary focus:outline-none"
                placeholder="Digite algo..."
              />
            </View>

            <Button
              title="Ir para Dashboard (Mock)"
              onPress={() => router.push('/dashboard')}
              color="#1E3A8A"
            />
          </View>
        </View>
      );
    }
    ```

- [ ] **10. Ajuste `tsconfig.json` para Path Aliases (`@/*`, `#/*`)**
    ```json
    // Já feito na Fase 0.1, mas valide se "baseUrl": "." e "paths" existem.
    ```

- [ ] **11. Commit & Push (Valida CI + Hot Reload)**
    ```bash
    git add .
    git commit -m "feat(fase0): setup expo router v3 + nativewind v4 + tailwind config + inter font"
    git push
    ```

---

## ✅ Critério de Aceite (Teste Manual no Celular)
1.  Rode `npm start`.
2.  Abra no **Expo Go (Android/iOS)** ou **Simulador**.
3.  **Visual:** Fundo escuro (`bg-background`), Card azul escuro (`bg-surface`), Texto branco (`text-text`), Input com borda cinza (`border-border`), Placeholder cinza médio.
4.  **Hot Reload:** Mude `text-textSecondary` para `text-primary` no `TextInput` label → Atualiza instantâneo no celular.
5.  **Web:** Abra `http://localhost:8081` no navegador → Mesmo visual.
6.  **TypeScript:** `npm run typecheck` passa sem erros.

---

## 🚨 Riscos / Pegadinhas Conhecidas
- **NativeWind v4 + Tailwind v3.4:** Exige `npm install --legacy-peer-deps` às vezes se houver conflito de `react-native` version.
- **Ordem Babel:** `nativewind/babel` **DEVE** vir **ANTES** de `react-native-reanimated/plugin`.
- **Metro Config:** `withNativeWind` envolve o config padrão do Expo.
- **Fontes:** Se usar `@expo-google-fonts/inter`, o `useFonts` carrega assíncrono. Tela fica branca até carregar (OK para Splash).
- **`className` vs `style`:** Use **apenas `className`**. Não misture `style={styles.x}` com `className` no mesmo elemento (conflito de precedência).

---

## 📚 Referências / Docs Oficiais
- [NativeWind v4 Docs](https://www.nativewind.dev/v4/overview/installation)
- [Expo Router v3 Docs](https://docs.expo.dev/router/introduction/)
- [Tailwind CSS v3.4](https://tailwindcss.com/blog/tailwindcss-v3-4)
