# Registro de Fases - ManutCar V3

## Fase 0: Fundacao e Infraestrutura [CONCLUIDA]
- [x] Repositorio Git e deploy continuo na Vercel (manutcarv3.vercel.app)
- [x] Estrutura base com Expo Router, TypeScript e NativeWind v2
- [x] Projeto Supabase configurado (Auth + PostgreSQL com RLS)
- [x] PWA instalavel com suporte offline-first

## Fase 1: Core Offline e Autenticacao [CONCLUIDA]
- [x] Autenticacao completa (Login e Cadastro via Supabase Auth)
- [x] Banco local WatermelonDB (SQLite no nativo / IndexedDB na Web)
- [x] Garagem com selecao em cascata (Marca -> Modelo + TCO + Uber)
- [x] Modo Rapido de Abastecimento (Gasolina, Etanol, GNV, Eletrico)
- [x] Registro de Manutencoes e Ganhos diarios
- [x] Dashboard centralizado com barras nativas em NativeWind
- [x] Exportacao de relatorio em CSV

## Fase 2: Nuvem e Sincronizacao Multi-dispositivo [CONCLUIDA E VALIDADA]
- [x] Sync Engine bidirecional (Celular <-> Supabase <-> PC)
- [x] Teste offline real em modo aviao (criacao, edicao e exclusao em cascata validados entre celular e PC)
- [x] Indicador visual de status de sincronizacao
- [x] Console de diagnostico restrito ao parametro ?debug=1

## Fase 3: Lucro Real, Alertas e Documentacao [EM ANDAMENTO]
- [x] Card de Lucro Liquido Real no Dashboard (com desconto automatico da Reserva Sugerida TCO)
- [ ] Corrigir filtro de datas zeradas nos alertas e adaptar campos para IPVA/Seguro/CRLV/GNV
- [ ] Card de estimativa FIPE, IPVA e vencimento de Licenciamento pela placa na aba Veiculos
- [ ] Importacao em lote via CSV/Excel
- [ ] Plano Pro e painel administrativo de metricas
