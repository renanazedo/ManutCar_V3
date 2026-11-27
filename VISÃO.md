# Visão do Produto: ManutCar

## 1. Problema
Motoristas (particulares, motoristas de app, pequenas frotas) perdem dinheiro e tempo por falta de controle simples e unificado de abastecimentos, manutenções e documentos do veículo. Planilhas são manuais, apps existentes são complexos ou caros.

## 2. Solução (MVP)
App mobile (React Native/Expo) **offline-first** para registro rápido de abastecimentos (3 campos: km, litros, valor), manutenções e documentos. Com importação em lote (CSV/Excel) para migração de dados históricos. Foco em UX "modo rápido" (one-hand use).

## 3. Modelo de Negócio: **Freemium Clássico** (Decisão 3/3)

### Plano Grátis (Vitalício)
- Abastecimentos ilimitados
- Manutenções básicas (registro + lembrete de km/data)
- 1 veículo
- Exportação CSV manual
- Anúncios discretos (banner inferior não intrusivo)

### Plano Pro (Assinatura Mensal/Anual)
- **Multi-veículos** (gestão de frota pessoal)
- **Relatórios Avançados**: PDF/Excel com gráficos (consumo, custo/km, ROI manutenção)
- **Backup & Sync na Nuvem** (multi-dispositivo, web view futuro)
- **Alertas Inteligentes**: Vencimento CRLV, IPVA, troca de óleo, pneus, revisões
- **Importação Automática** (futuro: apps de posto, e-mail, SMS)
- **Sem anúncios**
- Suporte prioritário

### Precificação Sugerida (Brasil)
- Mensal: R$ 14,90
- Anual: R$ 119,90 (33% off)
- *Lifetime* (opcional lançamento): R$ 299,90

## 4. Diferenciais Competitivos
1. **Modo Rápido**: 3 taps para registrar abastecimento (km, L, R$)
2. **Offline-First**: Funciona 100% sem internet
3. **Foco Fiscal/ROI**: Relatórios prontos para IR/Reembolso empresa
4. **LGPD by Design**: Dados locais, nuvem opcional, anonimização para analytics

## 5. Métricas de Sucesso (North Star)
- **Usuário Ativo Semanal (WAU)** registrando ≥ 1 abastecimento
- **Taxa Conversão Free → Pro** > 5% em 90 dias
- **Churn Pro** < 3% ao mês
- **NPS** > 50

## 6. Roadmap Pós-MVP
1. v1.1: Web Dashboard (view only) + Sync
2. v1.2: Módulo "Gestão de Pneus" (vida útil, rodízio, custo/km)
3. v1.3: API Pública + Integração Zapier/Make
4. v2.0: Marketplace (parcerias: seguro, oficina, pneus, lavagem) — receita afiliados

## 7. Riscos & Mitigação
| Risco | Prob. | Impacto | Mitigação |
|-------|-------|---------|-----------|
| Baixa conversão Pro | Média | Alto | A/B test paywall triggers; "Pro trial" 7 dias sem cartão |
| LGPD/Anúncios | Baixa | Crítico | Consentimento granular; Dados agregados só com opt-in explícito |
| Concorrência (grandes apps) | Alta | Médio | Nicho: "O melhor para motorista de app/frota pequena"; UX superior offline |

## 8. Decisões Técnicas Chave (Registradas)
- **Q1**: Stack: React Native (Expo) + TypeScript + SQLite (WatermelonDB) + RevenueCat (pagamentos)
- **Q2**: Entrada de dados: "Modo Rápido" (3 campos) + Importação CSV/Excel (migração)
- **Q3**: Monetização: **Freemium** (definido acima)
- **Q4**: Backend & Cloud: **Supabase** (PostgreSQL + Auth + Realtime + Edge Functions + Storage)
- **Q5**: **App Universal: Expo Router v3+ (File-based Routing) + NativeWind v4** — **Single Codebase** para iOS, Android e Web (PWA). Elimina monorepo, dual build, dual routing. `Platform.OS` resolve diferenças de UI. Deploy: EAS Build (Mobile) + `expo export -p web` → Vercel/Netlify.

## 9. Arquitetura de Backend & Sync (Decisão Q4)

### Stack Escolhida: Supabase
- **Por que:** PostgreSQL nativo, RLS nativo para isolamento multi-tenant, Edge Functions (Deno/TS) para lógica de sync, plano grátis generoso (500MB DB, 50k MAU), zero vendor lock-in real (`pg_dump`/`pg_restore`), SQL puro para relatórios web futuros.

### Componentes Principais

#### Auth
- **Provedores:** Email/Senha, OAuth (Google, Apple), Magic Link
- **MFA:** TOTP (Authenticator App) opcional para contas Pro
- **LGPD:** Consentimento granular no signup; exclusão de conta via API (GDPR compliance)

#### Database (PostgreSQL com RLS)
- **Isolamento:** Row Level Security (RLS) em **todas as tabelas** (`user_id = auth.uid()`)
- **Tabelas Core:** `vehicles`, `fuel_records`, `maintenance_records`, `documents`, `reminders`, `sync_metadata`
- **Migrações:** Versionadas via Supabase CLI (`supabase migration new`)
- **Índices:** Otimizados para queries offline-first (ex: `user_id + vehicle_id + date DESC`)

#### Sync Engine (Edge Functions - Deno/TypeScript)
- **Padrão:** **Outbox Pattern** + **Last-Write-Wins (LWW) por `updated_at` (timestamp UTC)** com `client_id` para desempate
- **Fluxo:**
  1. App local (WatermelonDB) escreve em tabela `outbox` local
  2. Sync Adapter envia batch para `POST /functions/v1/sync`
  3. Edge Function:
     - Valida JWT (RLS garante escopo)
     - Processa operações (upsert com `ON CONFLICT`)
     - Resolve conflitos: `MAX(updated_at)` vence; tie-break: `client_id` lexicográfico
     - Retorna `server_timestamp` + `sync_id` para confirmação
  4. App limpa `outbox` local, atualiza `last_synced_at`
- **Conflitos Complexos (ex: edição offline no mesmo registro em 2 devices):** LWW é aceitável para MVP. Futuro: CRDT (Yjs/Automerge) se necessário.

#### Storage
- **Buckets:** `receipts` (cupons fiscais), `documents` (CRLV, comprovantes), `avatars`
- **Políticas:** Private + Signed URLs (expiração 1h) geradas via Edge Function
- **Limites:** 5MB/arquivo (grátis); compressão client-side (Expo ImageManipulator)

#### Pagamentos (Stripe + Supabase Functions)
- **Webhooks:** `checkout.session.completed`, `customer.subscription.updated/deleted`, `invoice.payment_failed`
- **Edge Function:** Atualiza `profiles.plan = 'pro'|'free'`, `stripe_customer_id`, `subscription_status`
- **Portal do Cliente:** Link gerado via Function (`stripe.billingPortal.sessions.create`)

#### Hosting (PWA / Web Dashboard)
- **Frontend:** Vercel (deploy automático `main` → produção, `preview` branches)
- **Domínio:** `manutcar.app` (app) + `app.manutcar.app` (PWA) + `dash.manutcar.app` (Dashboard Web v1.1+)
- **CDN/Edge:** Vercel Edge Network (baixa latência BR)

---

## 10. Arquitetura Universal (Expo Router v3+)

### Estrutura do Projeto (Single Repo)
