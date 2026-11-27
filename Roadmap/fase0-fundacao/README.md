# Fase 0 — Fundação (Semanas 1-2)

**Objetivo:** Ambiente rodando, "Hello World" no seu celular, deploy automático configurado, PWA instalável e offline-first validado.

## 📋 Lista de Tarefas (Ordem de Execução)

| Ordem | Arquivo | Entregável Principal | Critério de Saída Rápido |
| :--- | :--- | :--- | :--- |
| 01 | `01-init-repo-github-actions.md` | Repo Git + CI/CD (Expo GitHub Action) | `push` na `main` → Build no Expo Cloud (sucesso) |
| 02 | `02-expo-router-nativewind-setup.md` | Expo Router v3 + NativeWind v4 + TypeScript | `npm start` → Abre no Expo Go → Tela com estilo Tailwind |
| 03 | `03-supabase-project-auth.md` | Projeto Supabase + Auth (Email/Google/Apple) + Variáveis de ambiente | Conexão Supabase OK no console (log `supabase.auth.getSession()`) |
| 04 | `04-pwa-config-deploy-vercel.md` | PWA configurada (`expo-pwa`) + Deploy Vercel (Produção) | Acessa `seu-app.vercel.app` no Chrome Mobile → "Adicionar à tela inicial" → Ícone na home |
| 05 | `05-teste-real-offline-first.md` | Validação Offline-First real (Modo Avião) | Abre app instalado (PWA ou Build) **sem internet** → Funciona |

---

## 🎯 Critério de Saída da Fase (Definition of Done)
> Você abre o app (ícone na tela do celular), **ativa o Modo Avião**, puxa para atualizar (pull-to-refresh) e vê uma tela bonita com seu nome/logado, **sem erros de rede**.

---

## ⚠️ Decisões Técnicas Fixas (Não Negociáveis Nesta Fase)
- **Stack:** Expo SDK 51+ (Managed Workflow) + TypeScript (`strict: true`).
- **Roteamento:** **Expo Router v3** (File-based, `app/` directory).
- **Estilização:** **NativeWind v4** (Tailwind CSS nativo). *Não usar `StyleSheet.create` nem `styled-components`.*
- **Backend:** **Supabase** (PostgreSQL + Auth + Realtime + Edge Functions).
- **CI/CD:** **Expo GitHub Actions** (EAS Build no cloud).
- **Web/PWA:** **Vercel** (Deploy automático do `expo export -p web`).
- **Git:** Commits convencionais (`feat:`, `fix:`, `chore:`, `docs:`).
