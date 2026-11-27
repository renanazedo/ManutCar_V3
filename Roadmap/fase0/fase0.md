# Fase 0 — Fundação (Semanas 1-2)
**Objetivo:** Ambiente rodando, "Hello World" no seu celular, deploy automático configurado.

| Entregável | O que você faz/valida | Por que importa |
| :--- | :--- | :--- |
| **Repo + CI/CD** | `git init` → GitHub → **Expo GitHub Action** (build automático a cada `push`) | Você dorme; a nuvem builda o app. |
| **Expo Router v3 + NativeWind v4** | `npx create-expo-app@latest -e with-router` → Configura `tailwind.config.js` | Base única para Mobile + Web + PWA. |
| **Supabase Project** | Cria projeto no painel → Guarda `ANON_KEY` + `URL` → Habilita **Auth (Email/Google/Apple)** | Backend grátis, seguro, escalável. |
| **PWA Instalável** | `expo install expo-pwa` → Gera ícones (`pwa-asset-generator`) → `expo export -p web` → Deploy **Vercel** (grátis) | Você abre `seu-app.vercel.app` no Chrome mobile → "Adicionar à tela inicial" → **Funciona offline (cache)**. |
| **Teste Real** | Instala no seu Android/iOS (Expo Go ou Build Preview) → Abre sem internet → **Funciona** | Valida a promessa #1: **Offline-First**. |

> **Critério de Saída:** Você abre o app (ícone na tela), sem internet, vê uma tela bonita com seu nome.
