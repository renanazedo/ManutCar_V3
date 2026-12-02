# Roadmap & Status de Desenvolvimento — ManutCar V3
**Última atualização:** 01/12/2026 — 21:46
**Repositório:** `renanazedo/ManutCar_V3` (branch `main`)
**Deploy Web/PWA:** `manutcarv3.vercel.app`
**Princípio:** Cada fase entrega valor real no celular e no navegador (Offline-First), sem infraestrutura invisível e sem complexidade desnecessária.

---

## 🎯 Fase 0 — Fundação (Concluída ✅)
- [x] **Repositório & Deploy Contínuo:** GitHub conectado à Vercel com deploy automático da branch `main` (sem dependência de conta EAS).
- [x] **Stack Universal Offline-First:** Expo Router (`app/(app)/(tabs)/...`), TypeScript e NativeWind v2.
- [x] **Backend & Segurança:** Projeto Supabase configurado com Auth e Row Level Security (RLS) nas 4 tabelas principais (`vehicles`, `fuel_records`, `maintenance_records`, `daily_earnings`).
- [x] **PWA Instalável & Polimento:** Funcionamento offline validado e console de debug (`Eruda`) restrito apenas ao parâmetro `?debug=1`.

---

## 🏗️ Fase 1 — Core Offline: "O Caderno Inteligente" (Concluída ✅)
- [x] **Banco Local Robusto:** WatermelonDB (SQLite nativo no mobile / LokiJS IndexedDB na Web).
- [x] **Tela "Garagem" (`vehicles.tsx`):** Cadastro em cascata Marca → Modelo + cálculo automático de TCO (Custo Total por Quilômetro) e elegibilidade Uber.
- [x] **Modo Rápido de Abastecimento (`fuel.tsx`):** Registro ágil para Gasolina, Etanol, GNV e Elétrico.
- [x] **Dashboard Offline & Lucro Líquido Real (`index.tsx`):** Cards nativos com NativeWind v2 exibindo Consumo Médio, Gasto do Mês, Reserva Sugerida (TCO) e Lucro Líquido Real (Mês Atual e Todo Período).
- [x] **Histórico & Exportação CSV:** Edição, exclusão e exportação manual em planilha CSV para controle fiscal e contador.

---

## ☁️ Fase 2 — Nuvem & Conta: "Meus Dados Me Seguem" (Concluída ✅)
- [x] **Autenticação Supabase:** Login e cadastro integrados com isolamento por `user_id`.
- [x] **Sync Bidirecional Multi-Dispositivo:** Criação em modo avião, subida automática ao reconectar, edição offline e exclusão em cascata validados na prática entre celular e PC.

---

## 🛠️ Fase 3 — Polimento, Offline-First Hardening, CSV, Notificações e Auditoria Técnica (Concluída ✅ — 100% validada em produção)
- [x] **Hardening do Sync Offline-First (`database/sync.ts`):**
  - Suporte a RFC 4122 UUID v1–v5 (compatibilidade total com IDs legados e novos).
  - Exclusão em cascata de registros filhos (`fuel_records`, `maintenance_records`, `daily_earnings`) quando veículo pai é deletado remotamente.
  - Filtro `user_id` em soft deletes para evitar vazamento cross-user.
  - Prevenção de ressurreição de tombstones locais pelo `applyRemote` do WatermelonDB.
- [x] **Fallback Reativo de Veículo Ativo (`index.tsx`, `earnings.tsx`, `fuel.tsx`, `maintenance.tsx`):** Seleção automática do primeiro veículo válido após deleção, troca ou sync; remoção de acoplamento direto ao banco Web em `earnings.tsx`.
- [x] **Proteção de Recuperação do Banco Web/PWA (`database/index.web.ts`):**
  - Verificação estrita de tabela ausente (`daily_earnings`) antes de iniciar recuperação.
  - Backup atômico no `localStorage` **antes** de `unsafeResetDatabase` — zero perda de dados em falha de migração.
- [x] **Simetria Importação/Exportação CSV Unificada (`src/utils/csvImporter.ts`, `utils/exportCsv.ts`, `index.tsx`):**
  - Exportação inclui `daily_earnings` (ganhos diários) com colunas dedicadas.
  - Parser RFC 4180 quote-aware (`parseCsvLine`) lida com aspas escapadas, delimitadores internos e CRLF.
  - Colunas claras: `hodometro` (km absoluto do veículo) vs `km_rodados` (km do turno/abastecimento).
- [x] **Desduplicação Diária e Normalização Início-do-Dia para Notificações Web/PWA (`src/utils/notifications.ts`):**
  - Chave de deduplicação por `id:data_vencimento` + limpeza de entradas antigas.
  - Datas normalizadas para meia-noite local (início do dia) — evita disparos duplicados por fuso/horário de verão.

---

## 🚀 Fase 4 — Crescimento e Monetização: Sistema de Indicações QR Code + Padrinho (Concluída ✅ — 100% validada em produção)
- [x] **Tabela `profiles` e Recompensa Automática no Supabase:**
  - Tabela `public.profiles` com RLS (`referral_code` único de 6 caracteres, `referred_by`, `pro_until`) e bloqueio de `UPDATE` direto pelo cliente.
  - Trigger `on_auth_user_created_profile` para geração automática do código no cadastro + RPC segura `claim_referral(p_code)` contra auto-indicação.
  - Ledger idempotente `public.referral_rewards` com triggers em `vehicles` e `fuel_records` concedendo **+30 dias de Plano Pro** ao padrinho assim que o indicado sincroniza 1 veículo ativo + 1 abastecimento ativo.
- [x] **Captura Silenciosa de `?ref=CODIGO` na Entrada do App (`app/_layout.tsx`):**
  - Leitura automática via `useGlobalSearchParams` e fallback Web na montagem antes de redirecionamentos, persistência em `@manutcar_pending_ref` e vinculação automática pós-login.
- [x] **Referral Card + QR Code no Rodapé do Dashboard (`app/(app)/(tabs)/index.tsx`):**
  - Link compartilhável `manutcarv3.vercel.app?ref=SEU_CODIGO`, QR Code gerado sem dependências externas (`qrserver.com`), contador de indicações totais/ativas, data de validade do Plano Pro, botão nativo de compartilhamento e cache offline por usuário (`@manutcar_referral_${user.id}`).
- [x] **Regra Freemium Offline-First na Tela de Veículos (`app/(app)/(tabs)/vehicles.tsx`):**
  - Limite de 1 veículo ativo no Plano Grátis e veículos ilimitados quando `proUntil > agora` (usando cache local + atualização silenciosa online), mantendo edição e exclusão totalmente liberadas.
- [x] **Identidade Visual Pro no Dashboard (`app/(app)/(tabs)/index.tsx`):**
  - Pílula dourada `PRO` discreta no cabeçalho quando o Plano Pro está ativo, com rolagem suave até o card de validade e indicações no rodapé.

---

## 📦 Fase 5 — Lançamento, Monetização Direta & Recursos Pro (Próxima — Ativa 🔄)
- [ ] **Checkout Direto Plano Pro (Stripe / Pix):** Assinatura mensal/anual com webhook atualizando `profiles.pro_until` automaticamente.
- [ ] **Relatórios Avançados & TCO por Modelo:** Exportação em PDF/Excel para Imposto de Renda e análise comparativa de Custo Total por Quilômetro.
- [ ] **Ganhos Uber e 99 via Encaminhamento de E-mail:** Importação automática dos resumos diários enviados pelos aplicativos sem exigir senha.
- [ ] **Beta Fechado & Lançamento Público:** Testes com motoristas reais, métricas de retenção (WAU) e publicação / divulgação orgânica.
