
Com base na análise completa dos arquivos de roadmap (Fase 0.1 a 0.5) versus o estado atual do código (commits
3d9884d a 6e04ba6), aqui está a lista de itens pendentes que exigem ação humana (não automatizáveis via geração
de código).

-----------------------------------------------------------------------------------------------------------------

🔴 Críticos (Bloqueiam CI/CD e Funcionamento)

1. Configuração EAS (Expo Application Services)

Arquivo: eas.json (falta projectId)

Ação:


# 1. Login (abre browser)

npx eas-cli@latest login



# 2. Inicializa projeto (cria projectId no eas.json automaticamente)

npx eas-cli@latest init --id <seu-projeto-id>

# OU se já criou no site: npx eas-cli@latest init


▌ Por que humano: Requer autenticação interativa (MFA/SSO) e vinculação de conta Expo.

2. Criação do Repositório Remoto & Push Inicial

Arquivo: .github/workflows/eas-build.yml (precisa do repo para rodar)

Ação:


# Opção A: GitHub CLI (requer gh auth login prévio)

gh repo create manutcar-v3 --private --source=. --push



# Opção B: Interface Web (github.com/new) + comandos locais

git remote add origin git@github.com:SEU_USER/manutcar-v3.git

git push -u origin main


3. GitHub Secrets (Obrigatório para CI)

Local: GitHub Repo > Settings > Secrets and variables > Actions

Ação: Adicionar New repository secret:

| Name | Value (Origem) |

| :--- | :--- |

| EXPO_TOKEN | expo.dev > Access Tokens > Create Token (ex: expo_xxx...) |

| EAS_PROJECT_ID | (Opcional) Valor do projectId gerado no passo 1. |

-----------------------------------------------------------------------------------------------------------------

🟡 Necessários para Funcionalidade (Supabase & PWA)

4. Projeto Supabase & Credenciais Reais

Arquivos: .env (local), app.config.js (Workbox URL)

Ações Manuais no Dashboard supabase.com:

 1 Create Project: Nome manutcar-prod, Região South America (São Paulo).
 2 Settings > API: Copie Project URL e anon public key.
 3 Authentication > Providers: Habilite Email (Confirm email: OFF para dev), Google, Apple (configurar OAuth
   IDs/Secrets nos respectivos consoles).
 4 Authentication > URL Configuration:
    • Site URL: https://seu-app.vercel.app (ou http://localhost:8081).
    • Redirect URLs: manutcar://auth/callback, http://localhost:8081/auth/callback,
      https://seu-app.vercel.app/auth/callback.
 5 Crie .env local (NÃO COMMITAR):


   EXPO_PUBLIC_SUPABASE_URL=https://SEU_ID.supabase.co

   EXPO_PUBLIC_SUPABASE_ANON_KEY=SUA_ANON_KEY

 6 Atualize app.config.js: Substitua SEU_PROJECT_ID na config workbox.runtimeCaching[0].urlPattern pelo host real
   do Supabase (ex: url.origin === 'https://abcdefghijklmnop.supabase.co').

5. Assets PWA (Design Obrigatório)

Pasta: assets/ (arquivos fonte para pwa-asset-generator)

Ação Humana (Design/Figma/Canva/Photoshop):

 1 Criar assets/icon.png — 1024x1024px, fundo #0B1220 ou transparente, logo centralizado.
 2 Criar assets/splash.png — 2048x2048px, fundo #0B1220, logo centralizado (área segura 40%).
 3 Criar assets/adaptive-icon.png — 1024x1024px, foreground Android (transparência nas bordas).

6. Geração dos Assets PWA (CLI)

Pré-requisito: Itens 4 e 5 concluídos.

Ação:


# Instala gerador (já no package.json devDeps)

npm install



# Gera ícones (maskable, apple, manifest) + manifest.webmanifest

npx pwa-asset-generator assets/icon.png assets/ --icon-only --background "#0B1220" --theme-color "#1E3A8A"
--manifest assets/manifest.webmanifest



# Gera Splash Screens (iOS/Android) + atualiza manifest

npx pwa-asset-generator assets/splash.png assets/ --splash-only --background "#0B1220" --manifest
assets/manifest.webmanifest


7. Build Web Local & Validação

Ação:


npm run build:web      # Gera pasta 'dist/'

npx serve dist         # Testa em http://localhost:3000

# Verificar: Service Worker ativo (DevTools > Application), Offline funciona (checkbox Offline > Refresh).


8. Deploy Vercel (Produção)

Ação no vercel.com:

 1 Add New Project > Import manutcar-v3.
 2 Framework Preset: Other.
 3 Build Command: npm run build:web (detecta do package.json).
 4 Output Directory: dist.
 5 Environment Variables: Adicione EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY.
 6 Deploy.
 7 (Opcional) Domains: Adicione manutcar.app / app.manutcar.app.

9. Lighthouse PWA Audit

Ação: Na URL do Vercel (ou localhost:3000), Chrome DevTools (F12) > Lighthouse > Progressive Web App > Analyze
page load. Meta: 100/100.

-----------------------------------------------------------------------------------------------------------------

🟢 Validação Final (Critério de Saída Fase 0)

10. EAS Build Preview (Binário Nativo)

Pré-requisito: Passos 1, 2, 3 concluídos.

Ação:


# Android (APK direto para instalar)

eas build -p android --profile preview --non-interactive



# iOS (Requer Apple Developer Program + Certificados configurados no EAS)

# eas build -p ios --profile preview --non-interactive


▌ Baixe o artefato (APK/IPA) no Expo Dashboard > Builds.

11. Teste Real Offline-First (Definição de Pronto)

Ação Física (Celular na mão):

 1 Instale APK (Android) ou PWA (Chrome > Adicionar à tela inicial).
 2 Abra o app online uma vez (hydration/cache).
 3 Feche o app completamente (swipe up).
 4 ATIVE MODO AVIÃO 📴 (WiFi OFF + Dados OFF).
 5 Abra o app pelo ícone na Home Screen.
 6 Valide:
    • Splash Screen aparece.
    • UI carrega instantaneamente (Tema Dark, Fonte Inter).
    • Navegação funciona (Router).
    • Console Remoto (chrome://inspect ou Safari Develop): Zero erros de rede para assets locais (JS, CSS,
      Fontes, Imagens). Erros de API Supabase (NetworkFirst) são esperados e OK.

-----------------------------------------------------------------------------------------------------------------

📋 Resumo Checklist Executivo

| # | Item | Responsável | Status |

| :--- | :--- | :--- | :--- |

| 1 | eas login + eas init (projectId) | Você | ⬜ Pendente |

| 2 | gh repo create + git push | Você | ⬜ Pendente |

| 3 | GitHub Secrets (EXPO_TOKEN) | Você | ⬜ Pendente |

| 4 | Criar Projeto Supabase + Auth + URLs | Você | ⬜ Pendente |

| 5 | Criar .env local com chaves reais | Você | ⬜ Pendente |

| 6 | Atualizar SEU_PROJECT_ID no app.config.js (Workbox) | Você | ⬜ Pendente |

| 7 | Criar assets/icon.png, splash.png, adaptive-icon.png | Você (Design) | ⬜ Pendente |

| 8 | Rodar pwa-asset-generator (2 comandos) | Você | ⬜ Pendente |

| 9 | npm run build:web + npx serve dist (Teste Local) | Você | ⬜ Pendente |

| 10 | Deploy Vercel + Env Vars | Você | ⬜ Pendente |

| 11 | Lighthouse PWA 100/100 | Você | ⬜ Pendente |

| 12 | eas build -p android --profile preview | Você | ⬜ Pendente |

| 13 | Teste Modo Avião Real (Celular Físico) | Você | ⬜ Pendente |

-----------------------------------------------------------------------------------------------------------------

Próximo Passo Recomendado: Execute os itens 1, 2, 3 (Infra/CI) e 4, 5 (Backend) em paralelo. Sem eles, o CI falha
e o app não conecta no banco. Depois foque nos Assets PWA (7, 8) para desbloquear o Deploy Vercel (10) e o Teste
Final (13).