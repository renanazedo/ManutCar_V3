# Roadmap & Status de Desenvolvimento — ManutCar V3
**Última atualização:** 01/12/2026 — 10:15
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

## 🚀 Fase 4 — Crescimento e Monetização: Sistema de Indicações QR Code + Padrinho (Próxima — Ativa 🔄)
- [ ] **Tabela `profiles` no Supabase com RLS:** Campos `referral_code` (único), `referred_by` (FK para `profiles`), `pro_until` (timestamp expiração Plano Pro); acesso aberto a todos os usuários autenticados.
- [ ] **Captura Silenciosa de `?ref=CODIGO` na Entrada do App:** Leitura via `expo-router` / `useLocalSearchParams` no `_layout` raiz; persistência no `profiles.referred_by` no primeiro login/cadastro; funciona via link compartilhado ou QR Code.
- [ ] **Referral Card no Rodapé do Dashboard (`index.tsx`):**
  - Link compartilhável `manutcarv3.vercel.app?ref=SEU_CODIGO`.
  - QR Code gerado client-side (ex: `qrcode.react` leve) com o mesmo link.
  - Contador de indicações válidas e lógica de recompensa: **1 mês grátis de Plano Pro por motorista ativo indicado** (ativo = ≥1 abastecimento ou ganho nos últimos 30 dias).
  - Botão nativo de compartilhamento (`Share.share` / Web Share API).
- [ ] **Análise de Código Existente para Integração (Em andamento):** Revisão de `earnings.tsx`, `fuel.tsx` e `exportCsv.ts` para identificar pontos de integração do sistema de indicações (exibição de status Pro, validação de limites de veículos, inclusão de `referral_code` no CSV).

---

## 📦 Fase 5 — Lançamento, Gamificação & Validação de Mercado (Futura)
- [ ] **Gamificação & Árvore de Indicações (Etapa 2):** Liberação automática de meses grátis do Plano Pro ao atingir metas de motoristas ativos indicados + visualização da rede/árvore de padrinhos no Painel Admin.
- [ ] **Monetização Freemium (Stripe / Webhooks):** Plano Grátis (1 veículo + indicações para desbloquear Pro) e Plano Pro (multi-veículos, relatórios avançados e sem anúncios).
- [ ] **Beta Fechado & Lançamento Público:** Testes com 20–50 motoristas de aplicativo reais, métricas de retenção (WAU) e publicação nas lojas / divulgação orgânica.
