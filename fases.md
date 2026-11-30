# Roadmap & Status de Desenvolvimento — ManutCar V3
**Última atualização:** 30/11/2026 — 16:38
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

## 🛠️ Fase 3 — Módulos "Dinheiro & Tranquilidade" (Em Andamento 🔄)

### Concluído ✅
- [x] **Formulário Adaptativo de Documentos (`maintenance.tsx`):** Ao selecionar `IPVA`, `CRLV / Licenciamento`, `Seguro` ou `Vistoria GNV`, oculta campos de oficina/hodômetro e exibe Valor, Data de Vencimento, Parcelas (até 12x) e Seguradora/Observações.
- [x] **Alertas Inteligentes no Dashboard (`index.tsx`):** Falsos alertas de 1970 corrigidos; avisos de destaque para vencimento de IPVA e risco de cobertura descoberta em atraso de Seguro.
- [x] **FIPE Realista + Impostos pela Placa (`src/utils/vehicleTaxes.ts` + `vehicles.tsx`):** Tabela offline refinada por modelo/versão/ano + consulta online opcional na BrasilAPI + edição manual salva localmente; cálculo de IPVA (regras RJ por combustível, isenção +15 anos e parcelamento 3x), datas de vencimento pelo final da placa e botões de atalho `+ Lançar IPVA` e `+ Lançar CRLV`.
- [x] **Agendamento & Filtro de Parcelas Futuras (`maintenance.tsx` e `index.tsx`):**
  - Parser de data brasileiro (`DD/MM/YYYY`) e cálculo mensal (`addMonths`) aplicados no parcelamento de Seguro e IPVA.
  - Parcela 1 registrada na data atual; Parcelas 2..N agendadas nos respectivos meses futuros.
  - Parcelas futuras ocultas por padrão atrás do botão `"Mostrar parcelas futuras (X)"` (com etiqueta `"Agendada"` ao expandir) e excluídas do gasto do mês e do Lucro Líquido Real até vencerem.
- [x] **Modal Multiplataforma de Exclusão (`maintenance.tsx`):** Substituição do `Alert.alert` nativo por modal visual compatível com PWA (celular e PC), permitindo excluir item individual ou toda a série de parcelas de uma vez.
- [x] **Notificações Locais Offline (`src/utils/notifications.ts`):** Alertas automáticos no dispositivo para fim de turno diário e vencimentos de Seguro, IPVA, CRLV e troca de óleo — compatível com Web/PWA sem dependências nativas externas.
- [x] **Campo "Posto" no Abastecimento (`database/models/FuelRecord.ts` + `app/(app)/(tabs)/fuel.tsx`):** Campo `stationName` (nullable) com chips de postos recentes e detecção automática via GPS/OpenStreetMap (`src/utils/gasStationFinder.ts`) com memória offline de coordenadas.
- [x] **Remoção do Botão Redundante "Adicionar Abastecimento" no Dashboard (`app/(app)/(tabs)/index.tsx`):** Interface mais limpa, acesso rápido mantido apenas na aba Abastecimento.
- [x] **Correção de Roteamento SPA na Vercel (`vercel.json` + `app.json` output 'single`):** Rewrite configurado e build single-page eliminam erros 404 no refresh do navegador em todas as abas.

### Pendente para Fechar a Fase 3 ⏳
- [ ] **Importação Rápida de Histórico via CSV:** Parser nativo leve (sem dependências pesadas) para migrar abastecimentos e manutenções de planilhas antigas.
- [ ] **Semente do Sistema de Indicações — MVP Padrinho (Etapa 1):**
  - Acesso aberto a todos os usuários, capturando automaticamente o código de indicação via link ou QR Code (`?ref=CODIGO`).
  - Tabela `profiles` no Supabase (com RLS) armazenando `referral_code`, `referred_by` e `pro_until`.
  - Card discreto no rodapé da tela inicial (`index.tsx`) com QR Code pessoal, botão de compartilhamento e contador de indicações (recompensa em meses grátis do Plano Pro).

---

## 🚀 Fase 4 — Lançamento, Gamificação & Validação de Mercado (Próxima)
- [ ] **Gamificação & Árvore de Indicações (Etapa 2):** Liberação automática de meses grátis do Plano Pro ao atingir metas de motoristas ativos indicados + visualização da rede/árvore de padrinhos no Painel Admin.
- [ ] **Monetização Freemium (Stripe / Webhooks):** Plano Grátis (1 veículo + indicações para desbloquear Pro) e Plano Pro (multi-veículos, relatórios avançados e sem anúncios).
- [ ] **Beta Fechado & Lançamento Público:** Testes com 20–50 motoristas de aplicativo reais, métricas de retenção (WAU) e publicação nas lojas / divulgação orgânica.
