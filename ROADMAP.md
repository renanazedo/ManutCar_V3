# Roadmap ManutCar V3 — Solo Founder (Não-Técnico)

> **Princípio:** Cada fase entrega **valor real no seu celular**. Nada de "infra invisível" por meses. Você valida, usa, mostra para motoristas, decide o próximo passo.

---

## 🎯 Fase 0 — Fundação (Semanas 1-2)
**Objetivo:** Ambiente rodando, "Hello World" no seu celular, deploy automático configurado.

| Entregável | O que você faz/valida | Por que importa |
| :--- | :--- | :--- |
| **Repo + CI/CD** | `git init` → GitHub → **Expo GitHub Action** (build automático a cada `push`) | Você dorme; a nuvem builda o app. |
| **Expo Router v3 + NativeWind v4** | `npx create-expo-app@latest -e with-router` → Configura `tailwind.config.js` | Base única para Mobile + Web + PWA. |
| **Supabase Project** | Cria projeto no painel → Guarda `ANON_KEY` + `URL` → Habilita **Auth (Email/Google/Apple)** | Backend grátis, seguro, escalável. |
| **PWA Instalável** | `expo install expo-pwa` → Gera ícones (`pwa-asset-generator`) → `expo export -p web` → Deploy **Vercel** (grátis) | Você abre `seu-app.vercel.app` no Chrome mobile → "Adicionar à tela inicial" → **Funciona offline (cache)**. |
| **Teste Real** | Instala no seu Android/iOS (Expo Go ou Build Preview) → Abre sem internet → **Funciona** | Valida a promessa #1: **Offline-First**. |

> **Critério de Saída:** Você abre o app (ícone na tela), sem internet, vê uma tela bonita com seu nome.

---

## 🏗️ Fase 1 — Core Offline: "O Caderno Inteligente" (Semanas 3-6)
**Objetivo:** Registrar abastecimento em 15s, ver gráfico de consumo, tudo **100% local (SQLite)**.

| Sprint | Entregável Técnico | Valor para Você (Motorista) |
| :--- | :--- | :--- |
| **1.1** | **WatermelonDB + LokiJS Adapter** (Schema: `vehicles`, `fuel_records`) | Banco robusto no celular. Não perde dado se app fechar. |
| **1.2** | **Tela "Garagem"** → Cadastra 1 veículo (Placa, Modelo, Ano, Km Atual) | Base para tudo. Km inicial = referência do 1º abastecimento. |
| **1.3** | **Modo Rápido Abastecimento** (Bottom Sheet: **Km + Litros + Valor Total** → Salva) | **Core UX.** 3 campos, teclado numérico, GPS opcional (posto), data/hora auto. |
| **1.4** | **Dashboard Offline** → Cards: **Consumo Médio (km/L), Custo/km, Gasto Mês, Próxima Troca (km)** | Você *vê* o lucro/prejuízo na hora. Gráficos simples (`react-native-svg-charts`). |
| **1.5** | **Histórico + Edição/Exclusão** (Swipe actions) | Errou o posto? Corrige em 2 taps. |
| **1.6** | **Exportar CSV** (Share Sheet → WhatsApp/Email/Drive) | Backup manual imediato. "Me manda a planilha pro contador". |

> **Critério de Saída:** Você roda 2 semanas **só com isso**. Registra tudo no posto, offline, vê os gráficos, exporta CSV. **Se não amar a UX, a gente refaz aqui — barato.**

---

## ☁️ Fase 2 — Nuvem & Conta: "Meus Dados Me Seguem" (Semanas 7-10)
**Objetivo:** Login, Backup automático, Multi-dispositivo, Plano Pro (Stripe).

| Sprint | Entregável Técnico | Valor para Você |
| :--- | :--- | :--- |
| **2.1** | **Auth Supabase** (Email/Senha + Google + Apple) + **Onboarding** (Cria veículo 1) | Usuário real. Dados não morrem se perder o celular. |
| **2.2** | **Sync Engine (Edge Function + Outbox Pattern)** → `POST /functions/v1/sync` | Você edita no celular → chega no WiFi → **sobe sozinho**. Abre no PC (Web) → tá lá. |
| **2.3** | **Indicador de Sync** (Ícone nuvem: ✅ Sincronizado / ⏳ Pendente / ⚠️ Erro) | Confiança. Você *sabe* que tá salvo. |
| **2.4** | **Web Dashboard (Read-Only)** → `dash.manutcar.app` (Expo Web) → Gráficos grandes (Recharts), Tabela ordenável, Filtros | Visão de gestor. Imprime relatório pro IR. |
| **2.5** | **Stripe + Supabase Function** → Checkout Pro (R$ 14,90/mês) → Webhook atualiza `plan = 'pro'\|'free'` | **Dinheiro real.** Free: 1 carro + anúncio. Pro: ∞ carros + PDF/Excel + Alertas + Sem ads. |
| **2.6** | **Paywall Nativo** (React Native IAP / RevenueCat opcional) → Restore Purchase | Conformidade Apple/Google. Usuário Pro loga no Web → já é Pro. |

> **Critério de Saída:** Você cria conta no seu app → cadastra 2 carros (Pro) → abastece offline → chega em casa → abre no notebook → **tudo lá, gráfico lindo, PDF gerado**.

---

## 🛠️ Fase 3 — Módulos "Dinheiro & Tranquilidade" (Semanas 11-16)
**Objetivo:** Completar o MVP vendável. Manutenção + Documentos + Alertas.

| Módulo | Features Mínimas (MVP) | Diferencial ManutCar |
| :--- | :--- | :--- |
| **Manutenção** | Tipo (Óleo, Pneu, Freio, Revisão, Outro) + Km + Valor + Oficina + Nota/Próxima (Km/Data) | **Custo/km por tipo** (ex: "Pneu custa R$ 0,08/km"). Lembrete aparece no Dashboard. |
| **Documentos** | CRLV, IPVA, Seguro, Licenciamento, CNH → **Vencimento + Foto/PDF** + Alerta 30/15/7/1 dia | **Nunca mais multa por esquecimento.** Alerta push local (funciona offline). |
| **Alertas Inteligentes** | Motor: "Troca óleo em 500 km" / Doc: "IPVA vence em 10 dias" / App: "Você não abastece há 7 dias?" | **Push Local (expo-notifications)** — não precisa servidor. Grátis, confiável. |
| **Importação CSV/Excel (Migração)** | Tela "Trazer meus dados" → Baixa template → Cola no Excel → Importa → **Valida linha a linha** | **Zero atrito migração.** Motorista traz 3 anos de planilha em 2 min. |

> **Critério de Saída:** App **completo para motorista sério**. Você usa no dia a dia, indica para 5 amigos motoristas, eles usam **sem você explicar**.

---

## 🚀 Fase 4 — Lançamento & Validação de Mercado (Semanas 17-20)
**Objetivo:** Colocar na mão de estranhos, medir, iterar.

| Ação | Ferramenta/Método | Meta |
| :--- | :--- | :--- |
| **TestFlight / Play Console Internal** | Builds `eas build -p ios/android --profile preview` | 20-50 beta testers (grupos WhatsApp motoristas, LinkedIn, indicação). |
| **Feedback Loop** | Typeform curto + **Mixpanel/Amplitude (grátis)** (Eventos: `fuel_saved`, `sync_success`, `pro_upgrade`) | **WAU > 40%**, **Crash-free > 99.9%**, **NPS > 50**. |
| **Landing Page** | `manutcar.app` (Vercel + Next.js/Expo Web) → SEO: "controle abastecimento motorista app", "app offline km/litro" | Captura emails para lista de espera. |
| **Launch (Prod)** | `eas submit` → App Store / Play Store | **Dia 1:** 100 usuários reais. **Mês 1:** 500. **Mês 3:** 2.000 + 5% Pro. |

---

## 📅 Resumo Visual (Timeline)

