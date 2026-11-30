# Relatório de Fases do Projeto ManutCar V3

> **Gerado em:** 2025-01-15  
> **Baseado em:** `resumo_atividade.md` (histórico de desenvolvimento e conversas)  
> **Status Geral:** MVP Funcional Validado — Fase 1 Concluída | Fase 2 Em Validação | Fase 3 Planejada

---

## 📋 Visão Geral das Fases Definidas

| Fase | Nome | Objetivo Principal | Status |
|------|------|-------------------|--------|
| **Fase 0** | Fundação e Infraestrutura | Ambiente rodando no celular com build automático e base de dados configurada | ✅ **Concluída** |
| **Fase 1** | Core Offline ("O Caderno Inteligente") | Login funcional, cadastro rápido de veículo/abastecimento offline e visualização de indicadores básicos | ✅ **Concluída** |
| **Fase 2** | Sincronização e Visão Admin | Dados sincronizados na nuvem e painel para acompanhamento de métricas do app | 🔄 **Em Validação** |
| **Fase 3** | Manutenção, Documentos e Monetização | Completar o ciclo de controle do motorista e liberar recursos Pro | 📋 **Planejada** |

---

## ✅ FASE 0 — Fundação e Infraestrutura (CONCLUÍDA)

### Objetivo
Ambiente rodando no celular com build automático e base de dados configurada.

### Entregas Realizadas
- [x] Projeto Supabase criado (Auth + PostgreSQL com RLS)
- [x] Build na Vercel destravado (`npx expo export -p web` gerando pasta `dist/` sem erros)
- [x] Configuração de variáveis de ambiente (EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, EAS_PROJECT_ID)
- [x] Assets PWA provisórios gerados (`icon.png`, `splash.png`, `adaptive-icon.png`)
- [x] Deploy na Vercel funcionando (`manutcarv3.vercel.app`)
- [x] Projeto EAS vinculado (`@manutcarv3s-team/manutcar-v3`)
- [x] Repositório GitHub configurado com secrets (EXPO_TOKEN)

### Validação
- Build web roda limpo localmente e na Vercel
- PWA instala no celular (testado no Android)
- Conexão com Supabase estabelecida

---

## ✅ FASE 1 — Core Offline ("O Caderno Inteligente") (CONCLUÍDA)

### Objetivo
Login funcional, cadastro rápido de veículo/abastecimento offline e visualização de indicadores básicos.

### Sprints Executadas

#### Sprint 1.1 — Supabase Cloud + Auth + Proteção de Rotas ✅
- [x] `lib/supabase.ts` configurado com AsyncStorage (`autoRefreshToken: true`, `persistSession: true`)
- [x] `contexts/AuthContext.tsx` expondo `session`, `user`, `loading`, `signIn`, `signUp`, `signOut`
- [x] Telas `app/(auth)/login.tsx` e `app/(auth)/register.tsx` (React Hook Form + Zod)
- [x] `app/_layout.tsx` protegido com `<AuthProvider>` e redirecionamento automático
- [x] Teste funcional validado: Cadastro, login, redirecionamento e logout funcionando

#### Sprint 1.2 — Banco Local Offline-First (LokiJS/IndexedDB) ✅
- [x] Schema LokiJS v3 com tabelas: `vehicles`, `fuel_records`, `maintenance_records`, `daily_earnings`
- [x] Models TypeScript: `Vehicle.ts`, `FuelRecord.ts`, `MaintenanceRecord.ts`, `DailyEarning.ts`
- [x] Adaptadores: `index.web.ts` (LokiJSAdapter) e `index.ts` (SQLiteAdapter para mobile nativo)
- [x] `npx tsc --noEmit` com 0 erros
- [x] `npx expo start --web -c` rodando limpo no navegador

#### Sprint 1.3 — Motor de Sincronização Bidirecional ✅
- [x] `contexts/SyncContext.tsx` com `pullChanges` / `pushChanges` / `syncNow`
- [x] Sync automático ao abrir app, ao reconectar e manual (botão nuvem)
- [x] Tratamento de erros PGRST204 (coluna inexistente) com remoção dinâmica e retry
- [x] Tratamento de erro 404/PGRST205 (tabela ausente) como aviso, não bloqueante
- [x] Logs claros `[Sync] tabela | operação | registros | duração | erro`
- [x] Interface de status: `Sincronizando`, `Offline`, `Sincronizado`, `Sincronização parcial`, `Falha`
- [x] `<SyncProvider>` integrado no `app/_layout.tsx` dentro de `<AuthProvider>`

#### Sprint 1.4 — Telas Funcionais (Garagem, Abastecimento, Manutenção, Dashboard) ✅
- [x] **Garagem** (`vehicles.tsx`): Cadastro com Marca → Modelo + Motorização, busca rápida, elegibilidade Uber (X/Comfort/Black/Entregas), TCO base estimado, edição de veículo preservando histórico
- [x] **Abastecimento** (`fuel.tsx`): Modo rápido (<30s), 3 campos essenciais (Km, Volume, Valor Total), suporte GNV (m³), Elétrico (kWh), Flex/Gasolina/Etanol/Diesel (L), cálculo R$/unidade em tempo real
- [x] **Manutenção** (`maintenance.tsx`): 5 campos (Tipo, Descrição, Km, Valor, Próxima Troca), campo opcional "Oficina/Local"
- [x] **Dashboard** (`index.tsx`): TCO realista (com redução automática para GNV), seletor Margem de Lucro (50%/80%/100%), piso mínimo R$/km, cards de consumo separados por unidade (km/L, km/m³, km/kWh), próxima manutenção, distribuição de gastos

#### Sprint 1.5 — Edição Rápida + Exportação CSV ✅
- [x] Botão "Editar" nos históricos de Abastecimento e Manutenção
- [x] Campo opcional "Oficina/Local" nas manutenções (salvo sem alterar schema, incluído no CSV)
- [x] `utils/exportCsv.ts`: CSV com separador `;`, BOM UTF-8, padrão Excel Brasil
- [x] Botão "Exportar Planilha (CSV)" no Dashboard

#### Qualidade e UX ✅
- [x] Contraste & Dark Mode: `userInterfaceStyle: 'light'`, cores explícitas nos inputs/chips
- [x] PlaceholderTextColor `#64748B`, texto `#0F172A` para legibilidade no modo escuro
- [x] Busca rápida no seletor de veículos (filtro por 2 letras)
- [x] Chips de modelo/motorização com `flex-wrap` sem truncar texto

### Validação Real (Teste Pessoal do Fundador)
> *"Criei uma conta no celular, cadastrei veículo, abastecimento, manutenção e ganhos. Abri no PC e os dados estavam lá."*
- Fluxo multi-dispositivo (Celular ↔ PC) validado
- Sincronização entre dispositivos via Supabase funcionando
- Dados persistem offline e sincronizam ao reconectar

---

## 🔄 FASE 2 — Sincronização e Visão Admin (EM VALIDAÇÃO)

### Objetivo
Dados sincronizados na nuvem e painel para acompanhamento de métricas do app.

### Entregas Parciais
- [x] **Sync Engine**: Envio automático dos dados locais para o Supabase ao conectar na internet (implementado na Sprint 1.3)
- [x] Tabelas Supabase alinhadas com 4 tabelas: `vehicles`, `fuel_records`, `maintenance_records`, `daily_earnings`
- [x] RLS configurado por `user_id = auth.uid()`
- [x] Sync no PC validado (puxa dados do Supabase corretamente)

### Pendências de Validação
- [ ] **Teste de Modo Avião Estrito**: Registrar abastecimento em modo avião → fechar e reabrir app → religar internet → confirmar sincronização no PC
- [ ] **Unificação de Dados Históricos**: Dados cadastrados no navegador do celular (Android) antes das correções de sync ainda não subiram para o Supabase (precisa forçar reenvio local)
- [ ] **Query SQL de Métricas Admin**: Consulta pronta para rodar no SQL Editor do Supabase (total usuários, veículos, abastecimentos, manutenções, ganhos)

### Problema Identificado
> *"Os dados já cadastrados anteriormente no navegador do celular (Android) ainda não apareceram no PC (o PC puxou 0 registros do Supabase, indicando que o celular ainda não conseguiu concluir o push dos registros locais dele para a nuvem)."*

**Causas prováveis:**
1. Cache antigo do PWA/Service Worker no celular
2. Erro silencioso no `pushChanges` (coluna/tipo ou `user_id` diferente)

**Próxima ação:** Inspecionar console do Chrome no Android (`chrome://inspect/#devices` ou Eruda via `?debug=1`) ao clicar em Sincronizar.

---

## 📋 FASE 3 — Manutenção, Documentos e Monetização (PLANEJADA)

### Objetivo
Completar o ciclo de controle do motorista e liberar recursos Pro.

### Itens Planejados (Backlog em `docs/IDEAS_BACKLOG.md`)

#### Fase 3 — Parte 1: Ganhos Diários & Lucro Real (Prioridade Alta)
- [ ] **Tela Rápida de Ganhos Diários** (`earnings.tsx`): Registro em 10s (Uber/99/InDrive/Particular), Km rodados no turno, cálculo automático
- [ ] **Card "Lucro Líquido Real" no Dashboard**: Ganhos Brutos − (Combustível + Manutenção) = Lucro Líquido
- [ ] **Reserva Sugerida do Carro**: Quanto separar por dia/semana para desgaste/manutenção futura baseado no TCO
- [ ] **Calculadora "Vale a Pena a Corrida?"**: Simulador rápido usando R$/km real do veículo

#### Fase 3 — Parte 2: Módulo de Documentos & Alertas (Prioridade Alta)
- [ ] Cadastro de documentos: CRLV, IPVA, Seguro, Vistoria Anual GNV, CNH, DAS-MEI
- [ ] Alertas locais de vencimento (push notification offline)
- [ ] Exibição de alertas preventivos no Dashboard

#### Fase 3 — Parte 3: Importação em Lote (Prioridade Média)
- [ ] Migração simples via planilha CSV (template padrão)
- [ ] Tela "Trazer meus dados" para motoristas migrarem histórico antigo

#### Plano Pro / Pós-MVP (Estacionado no Backlog)
- [ ] Captura automática de e-mails Uber/99 via Inbound Email (Cloudflare Email Routing → Webhook → Supabase Edge Function)
- [ ] Integração Bluetooth (BLE) com leitor OBD2 (ELM327)
- [ ] Painel `/admin` dentro do app (substituído por Query SQL no Supabase durante MVP)
- [ ] Gestão de Pneus: Controle de vida útil, rodízio, custo/km específico
- [ ] Base de referência R$/km completo (benchmark de mercado por modelo)

---

## 📊 Resumo de Progresso por Categoria

| Categoria | Concluído | Em Andamento | Pendente | Total |
|-----------|-----------|--------------|----------|-------|
| **Infraestrutura** | 7 | 0 | 0 | 7 |
| **Autenticação** | 5 | 0 | 0 | 5 |
| **Banco Local (Offline)** | 6 | 0 | 0 | 6 |
| **Sincronização** | 7 | 1 | 1 | 9 |
| **Telas Core (Garagem/Abastecimento/Manutenção)** | 12 | 0 | 0 | 12 |
| **Dashboard & Indicadores** | 8 | 0 | 2 | 10 |
| **Exportação/Edição** | 5 | 0 | 0 | 5 |
| **Ganhos Diários** | 1 (tela criada) | 0 | 4 | 5 |
| **Documentos & Alertas** | 0 | 0 | 6 | 6 |
| **Importação/Integrações** | 0 | 0 | 4 | 4 |

---

## 🎯 Próximos Passos Imediatos (Ordem de Prioridade)

1. **Validar Teste de Modo Avião** (Fecha Fase 2)
   - Testar ciclo completo offline → online no celular
   - Forçar reenvio de dados históricos presos no IndexedDB do celular

2. **Implementar Ganhos Diários + Lucro Líquido Real** (Inicia Fase 3)
   - Completar `earnings.tsx` (já existe estrutura)
   - Atualizar Dashboard para cruzar ganhos vs gastos

3. **Gerar Query SQL de Métricas Admin**
   - Consulta única para acompanhar crescimento no Supabase

4. **Módulo de Documentos & Alertas**
   - Maior valor percebido pelo motorista (evita multas, vistoria GNV, IPVA)

---

## 🏷️ Tags de Status

- ✅ **Concluído e Validado** = Funcionalidade implementada, testada em dispositivo real, sincronizando
- 🔄 **Em Validação** = Código pronto, mas precisa de teste de cenário crítico (modo avião, sync histórico)
- 📋 **Planejado** = Definido no backlog, aguardando priorização
- ⏸️ **Estacionado** = Ideia válida mas fora do escopo MVP (Plano Pro)

---

## 📝 Observações Finais

O projeto **ManutCar V3** atingiu o estado de **MVP Funcional** com:
- ✅ Core offline-first completo (cadastro, edição, listagem, exportação)
- ✅ Sincronização bidirecional implementada e testada entre dispositivos
- ✅ Build automatizado na Vercel + PWA instalável
- ✅ Stack enxuta: React Native + Expo + TypeScript + Supabase + LokiJS

**Gargalo atual:** Validação do teste de modo avião e unificação dos dados históricos do celular para o Supabase. Uma vez resolvido, o projeto está pronto para entrar na Fase 3 com foco em **Ganhos Diários** e **Documentos/Alertas** — os dois módulos de maior valor percebido pelo motorista de aplicativo.
