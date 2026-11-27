# Fase 0.1 — Init Repo & GitHub Actions (CI/CD)

> **Tempo Estimado:** 30-60 min | **Dependência:** Nenhuma (Início do projeto)

---

## 🎯 Objetivo Claro
Repositório Git no GitHub com **Expo GitHub Action** configurado: todo `push` na `main` dispara build automático (Preview/Production) no EAS Cloud. Você não roda `eas build` localmente.

---

## 🛠️ Passos de Execução (Checklist Técnico)

- [ ] **1. Crie a pasta do projeto e inicie o Git**
    ```bash
    mkdir manutcar-v3 && cd manutcar-v3
    git init
    ```

- [ ] **2. Crie o repositório no GitHub (via CLI ou Web)**
    - Nome: `manutcar-v3` (Privado recomendado inicialmente)
    - **Não** inicialize com README, .gitignore ou License (faremos localmente).
    ```bash
    gh repo create manutcar-v3 --private --source=. --push
    # Ou crie no site e: git remote add origin git@github.com:SEU_USER/manutcar.git
    ```

- [ ] **3. Crie `.gitignore` padrão Expo/Node**
    ```bash
    npx gitignore node
    # Adicione manualmente ao final do .gitignore:
    echo -e "\n# Expo\n.expo\ndist\nweb-build\n# EAS\n.eas\n# IDE\n.vscode\n.idea\n# OS\n.DS_Store" >> .gitignore
    ```

- [ ] **4. Crie `package.json` mínimo para scripts de CI**
    ```json
    {
      "name": "manutcar",
      "version": "1.0.0",
      "main": "expo-router/entry",
      "scripts": {
        "start": "expo start",
        "android": "expo start --android",
        "ios": "expo start --ios",
        "web": "expo start --web",
        "lint": "expo lint",
        "typecheck": "tsc --noEmit",
        "test": "jest",
        "prebuild": "expo prebuild --clean",
        "eas:build": "eas build",
        "eas:submit": "eas submit"
      },
      "dependencies": {},
      "devDependencies": {},
      "private": true
    }
    ```

- [ ] **5. Instale dependências base (Expo, React, React Native, TypeScript)**
    ```bash
    npm install expo@latest react@latest react-native@latest typescript@latest
    # Instala tipos
    npm install -D @types/react @types/react-native
    ```

- [ ] **6. Configure `tsconfig.json` (Base Expo Router v3)**
    ```json
    {
      "extends": "expo/tsconfig.base",
      "compilerOptions": {
        "strict": true,
        "baseUrl": ".",
        "paths": {
          "@/*": ["./*"],
          "#/*": ["./*"]
        }
      },
      "include": ["**/*.ts", "**/*.tsx", ".expo/types/**/*.ts", "expo-env.d.ts"],
      "exclude": ["node_modules", "dist", "web-build"]
    }
    ```

- [ ] **7. Crie estrutura de pastas inicial (`app/` para Router v3)**
    ```bash
    mkdir -p app
    # Crie um _layout.tsx mínimo para o router não quebrar
    cat > app/_layout.tsx << 'EOF'
    import { Stack } from 'expo-router';
    export default function RootLayout() {
      return <Stack screenOptions={{ headerShown: false }} />;
    }
    EOF
    # Crie index.tsx (tela inicial temporária)
    cat > app/index.tsx << 'EOF'
    import { View, Text, StyleSheet } from 'react-native';
    export default function Home() {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>ManutCar - Fase 0 Init</Text>
        </View>
      );
    }
    const styles = StyleSheet.create({
      container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0B1220' },
      title: { color: '#E8EAED', fontSize: 24, fontWeight: '600' },
    });
    EOF
    ```

- [ ] **8. Configure EAS (Expo Application Services) - Requer conta Expo**
    ```bash
    npx eas-cli@latest login
    npx eas-cli@latest init --id <seu-projeto-id> # Gera eas.json
    ```
    *Edite `eas.json` gerado para ter profiles `development`, `preview`, `production` (padrão CLI costuma criar).*

- [ ] **9. Crie GitHub Action para Build Automático (`.github/workflows/eas-build.yml`)**
    ```bash
    mkdir -p .github/workflows
    cat > .github/workflows/eas-build.yml << 'EOF'
    name: EAS Build on Push
    on:
      push:
        branches: [main]
      pull_request:
        branches: [main]
    jobs:
      build:
        name: Build on EAS
        runs-on: ubuntu-latest
        steps:
          - name: Checkout repository
            uses: actions/checkout@v4
          - name: Setup Node
            uses: actions/setup-node@v4
            with:
              node-version: '20.x'
              cache: npm
          - name: Install dependencies
            run: npm ci
          - name: Setup EAS
            uses: expo/expo-github-action@v8
            with:
              eas-version: latest
              token: ${{ secrets.EXPO_TOKEN }}
          - name: Build on EAS (Preview Profile)
            run: eas build --platform all --profile preview --non-interactive --no-wait
    EOF
    ```

- [ ] **10. Configure Secrets no GitHub (Settings > Secrets > Actions)**
    - `EXPO_TOKEN`: Gere em `expo.dev` > Access Tokens > Create Token.
    - (Opcional) `EAS_PROJECT_ID`: Se não estiver no `eas.json` commitado.

- [ ] **11. Commit Inicial & Push (Dispara o 1º Build)**
    ```bash
    git add .
    git commit -m "chore(fase0): init repo, typescript, expo router v3 structure, eas github action"
    git push -u origin main
    ```

---

## ✅ Critério de Aceite (Teste Manual)
1.  Acesse **GitHub > Actions**. Veja o workflow "EAS Build on Push" rodando (amarelo/verde).
2.  Acesse **Expo Dashboard (expo.dev) > Builds**. Veja o build `preview` para iOS e Android em andamento ou concluído.
3.  Baixe o artifact (APK/IPA) ou instale via QR Code no Expo Go (se build `development`) — **Build Preview não roda no Expo Go, precisa instalar o arquivo nativo**.

---

## 🚨 Riscos / Pegadinhas Conhecidas
- **`expo-router` v3 exige `main: "expo-router/entry"` no `package.json`.**
- **EAS Build grátis tem limite de concorrência/minutos.** `--no-wait` devolve o controle ao GitHub Action rápido.
- **`eas.json`:** Certifique-se que `preview` tem `distribution: "internal"` (para instalar no celular via link) e `production` tem `distribution: "store"`.
- **Secrets:** Sem `EXPO_TOKEN` no GitHub, o Action falha na autenticação EAS.

---

## 📚 Referências / Docs Oficiais
- [Expo Router v3 Installation](https://docs.expo.dev/router/installation/)
- [EAS GitHub Actions](https://docs.expo.dev/eas/ci-cd/github-actions/)
- [EAS Build Configuration (eas.json)](https://docs.expo.dev/build/eas-json/)
