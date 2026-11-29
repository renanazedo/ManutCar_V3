# Backlog de Ideias - ManutCar V3

## Curto Prazo (Fechamento Fase 1)
- [x] Catálogo Marca → Modelo em cascata com TCO e Margem de Lucro
- [ ] Exportação CSV (Sprint 1.6) para planilha/WhatsApp/Contador
- [ ] Edição rápida de lançamentos (Sprint 1.5)

## Médio Prazo (Fase 3 — Motoristas de App)
- [ ] Tela rápida de Ganhos Diários (Uber / 99 / InDrive) para Lucro Líquido Real
- [ ] Importação de relatórios CSV da Uber e 99
- [ ] Indicador de "Reserva Sugerida do Carro" (quanto guardar por dia para manutenção/IPVA/pneus)
- [ ] Módulo de Documentos (CRLV, IPVA, Seguro, Vistoria GNV, CNH, DAS-MEI) com alertas push locais offline

## Longo Prazo / Plano Pro (Pós-MVP)
- [ ] Captura automática de resumos da Uber/99 via e-mail exclusivo (Inbound Email → Webhook → Supabase Edge Function)
- [ ] Integração Bluetooth (BLE) com leitor OBD2 (ELM327) para leitura de falhas DTC, bateria e hodômetro
- [ ] Painel Admin Web protegido (`/admin`) para acompanhar usuários ativos, veículos cadastrados e assinantes Pro (no MVP, usar query SQL no Supabase)
