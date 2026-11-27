# Fase 2 — Nuvem & Conta: "Meus Dados Me Seguem" (Semanas 7-10)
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
