# Roadmap e Status de Desenvolvimento - ManutCar V3

Ultima atualizacao: 06/12/2026 - 12:39
Repositorio: renanazedo/ManutCar_V3 (branch main)
Deploy Web/PWA: manutcarv3.vercel.app
Principio: Cada fase entrega valor real no celular e no navegador (Offline-First), sem infraestrutura invisivel e sem complexidade desnecessaria.

## Fase 0 - Fundacao [CONCLUIDA]

* Repositorio e Deploy Continuo: GitHub conectado a Vercel com deploy automatico da branch main (sem dependencia de conta EAS).
* Stack Universal Offline-First: Expo Router (app/(app)/(tabs)/...), TypeScript e NativeWind v2.
* Backend e Seguranca: Projeto Supabase configurado com Auth e Row Level Security (RLS) nas 4 tabelas principais (vehicles, fuel_records, maintenance_records, daily_earnings).
* PWA Instalavel e Polimento: Funcionamento offline validado e console de debug (Eruda) restrito apenas ao parametro ?debug=1.

## Fase 1 - Core Offline: "O Caderno Inteligente" [CONCLUIDA]

* Banco Local Robusto: WatermelonDB (SQLite nativo no mobile / LokiJS IndexedDB na Web).
* Tela Garagem (vehicles.tsx): Cadastro em cascata Marca -> Modelo + calculo automatico de TCO (Custo Total por Quilometro) e elegibilidade Uber.
* Modo Rapido de Abastecimento (fuel.tsx): Registro agil para Gasolina, Etanol, GNV e Eletrico.
* Dashboard Offline e Lucro Liquido Real (index.tsx): Cards nativos com NativeWind v2 exibindo Consumo Medio, Gasto do Mes, Reserva Sugerida (TCO) e Lucro Liquido Real (Mes Atual e Todo Periodo).
* Historico e Exportacao CSV: Edicao, exclusao e exportacao manual em planilha CSV para controle fiscal e contador.

## Fase 2 - Nuvem e Conta: "Meus Dados Me Seguem" [CONCLUIDA]

* Autenticacao Supabase: Login e cadastro integrados com isolamento por user_id.
* Sync Bidirecional Multi-Dispositivo: Criacao em modo aviao, subida automatica ao reconectar, edicao offline e exclusao em cascata validados na pratica entre celular e PC.

## Fase 3 - Polimento, Hardening e Auditoria Tecnica [CONCLUIDA]

* Hardening do Sync Offline-First (database/sync.ts):
  * Suporte a RFC 4122 UUID v1-v5 (compatibilidade total com IDs legados e novos).
  * Exclusao em cascata de registros filhos (fuel_records, maintenance_records, daily_earnings) quando veiculo pai e deletado remotamente.
  * Filtro user_id em soft deletes para evitar vazamento cross-user.
  * Prevencao de ressurreicao de tombstones locais pelo applyRemote do WatermelonDB.
* Fallback Reativo de Veiculo Ativo (index.tsx, earnings.tsx, fuel.tsx, maintenance.tsx): Selecao automatica do primeiro veiculo valido apos delecao, troca ou sync; remocao de acoplamento direto ao banco Web em earnings.tsx.
* Protecao de Recuperacao do Banco Web/PWA (database/index.web.ts):
  * Verificacao estrita de tabela ausente (daily_earnings) antes de iniciar recuperacao.
  * Backup atomico no localStorage antes de unsafeResetDatabase - zero perda de dados em falha de migracao.
* Simetria Importacao/Exportacao CSV Unificada (src/utils/csvImporter.ts, utils/exportCsv.ts, index.tsx):
  * Exportacao inclui daily_earnings (ganhos diarios) com colunas dedicadas.
  * Parser RFC 4180 quote-aware (parseCsvLine) lida com aspas escapadas, delimitadores internos e CRLF.
  * Colunas claras: hodometro (km absoluto do veiculo) vs km_rodados (km do turno/abastecimento).
* Desduplicacao Diaria e Normalizacao Inicio-do-Dia para Notificacoes Web/PWA (src/utils/notifications.ts):
  * Chave de deduplicacao por id:data_vencimento + limpeza de entradas antigas.
  * Datas normalizadas para meia-noite local (inicio do dia) - evita disparos duplicados por fuso/horario de verao.

## Fase 4 - Crescimento e Sistema de Indicacoes QR Code + Padrinho [CONCLUIDA]

* Tabela public.profiles e Recompensa Automatica no Supabase:
  * Tabela public.profiles com RLS (referral_code unico de 6 caracteres, referred_by, pro_until) e bloqueio de UPDATE direto pelo cliente.
  * Trigger on_auth_user_created_profile para geracao automatica do codigo no cadastro + RPC segura claim_referral(p_code) contra auto-indicacao.
  * Ledger idempotente public.referral_rewards com triggers em vehicles e fuel_records concedendo +30 dias de Plano Pro ao padrinho assim que o indicado sincroniza 1 veiculo ativo + 1 abastecimento ativo.
* Captura Silenciosa de ?ref=CODIGO na Entrada do App (app/_layout.tsx):
  * Leitura automatica via useGlobalSearchParams e fallback Web na montagem antes de redirecionamentos, persistencia em @manutcar_pending_ref e vinculacao automatica pos-login.
* Referral Card + QR Code no Rodape do Dashboard (app/(app)/(tabs)/index.tsx):
  * Link compartilhavel manutcarv3.vercel.app?ref=SEU_CODIGO, QR Code gerado sem dependencias externas (qrserver.com), contador de indicacoes totais/ativas, data de validade do Plano Pro, botao nativo de compartilhamento e cache offline por usuario (@manutcar_referral_${user.id}).
* Regra Freemium Offline-First na Tela de Veiculos (app/(app)/(tabs)/vehicles.tsx):
  * Limite de 1 veiculo ativo no Plano Gratis e veiculos ilimitados quando proUntil > agora (usando cache local + atualizacao silenciosa online), mantendo edicao e exclusao totalmente liberadas.
* Identidade Visual Pro no Dashboard (app/(app)/(tabs)/index.tsx):
  * Pilula dourada PRO discreta no cabecalho quando o Plano Pro esta ativo, com rolagem suave ate o card de validade e indicacoes no rodape.

## Fase 5 - Monetizacao e Recursos Pro [EM ANDAMENTO]

* [CONCLUIDO] Relatorios Avancados Pro (src/utils/advancedReport.ts + index.tsx): Resumo financeiro auxiliar para Contador/IR (Mes Atual e Todo o Periodo), receita por plataforma, evolucao mensal, Custo Real/km, Tarifa Minima Recomendada/km (+35%), impressao/PDF A4 no Web + resumo compartilhavel no Mobile, Planilha Contador (.CSV UTF-8 pt-BR) e trava Freemium para usuarios Gratis.
* [CONCLUIDO] Checkout Direto Plano Pro (Pix / Stripe): Edge Functions create-checkout e stripe-webhook no Supabase com deploy automatizado via GitHub Actions, suporte a assinatura recorrente no Cartao e pagamento avulso via Pix (mensal 30 dias a R$ 14,90 e anual 365 dias a R$ 119,90), modal de upgrade Pro integrado no app e liberacao automatica de pro_until em public.profiles validada ponta a ponta.
* [CONCLUIDO] FIPE Persistente e Motor Unico de TCO Realista (database/schema.ts v4, database/sync.ts, src/utils/tcoEngine.ts, vehicles.tsx, index.tsx, advancedReport.ts): Persistencia offline-first e sincronizacao na nuvem do valor FIPE oficial (BrasilAPI) e manual, migracao automatica do cache legado, calculo unificado de TCO separando Custo Variavel Observado, Custos Fixos + Depreciacao sobre FIPE e Provisao de Desgaste sem dupla contagem.
* [CONCLUIDO] Importacao Inteligente Custo Zero - Nucleo (src/utils/documentParser.ts + vehicles.tsx): Leitura local no aparelho sem API paga (PDF Digital CDT/CRLV com extracao espacial x,y de Marca e Modelo, OCR local de prints/fotos, CSV Uber/99, agendamento automatico e idempotente de CRLV e IPVA na Garagem) e trava Freemium (CNH/CRLV gratis no 1o veiculo + ate 5 importacoes de ganhos/mes gratis; ilimitado no Pro).
* [CONCLUIDO] Refinamento FIPE na Importacao de CRLV (src/utils/documentParser.ts + src/utils/vehicleTaxes.ts + vehicles.tsx): Normalizacao de siglas de marcas DENATRAN (VW, CHEV, GM, etc.) e casamento aproximado por palavras-chave (tokens) + Ano Modelo na BrasilAPI para evitar falha de busca em modelos abreviados no CRLV, com aviso discreto para confirmacao da versao exata.
* [CONCLUIDO] Calculo Realista de IPVA e Licenciamento por Estado/UF (src/utils/vehicleTaxes.ts + vehicles.tsx + maintenance.tsx): Tabela estatica das 27 UFs com aliquotas oficiais de IPVA e taxas estimadas de licenciamento, regras especiais de combustivel (ex: desconto GNV no RJ de 1,5% vs 4% padrao, etanol/eletrico em SP), isencao automatica por idade do veiculo na UF, extracao automatica da UF no CRLV, seletor manual na Garagem e sincronizacao automatica de custos nos agendamentos [AUTO-DOC] (persistido fora do Schema v4).
* [CONCLUIDO] Parcelamento Universal, Quitacao Rapida e Agrupamento em Acordeao (app/(app)/(tabs)/maintenance.tsx + index.tsx): Parcelamento opcional na criacao e na edicao tanto para documentos (IPVA e Seguro) quanto para manutencoes mecanicas no cartao (preservando hodometro e alerta de km na 1a parcela), botao Quitar/Desfazer em 1 toque via tag [PAGO] em notes (sem alterar o Schema v4), cards agrupados em acordeao recolhido por padrao no Historico e alertas do Dashboard ignorando itens quitados.
* [CONCLUIDO] Polimento Mobile do Dashboard e Fluxo Especifico de CNH (app/(app)/(tabs)/index.tsx + maintenance.tsx): Correcao de contraste no tema escuro e overflow mobile, toggle de periodo no card de Lucro Liquido Real, acordeao recolhido no Detalhamento do TCO Realista, formulario contextual para CNH (vencimento no topo, taxa opcional, chips de categoria e toggle EAR em 1 toque) e alerta critico multi-veiculo de CNH (30 dias de antecedencia) sem alterar o Schema v4.
* [CONCLUIDO] Login Social com Google no Web/PWA (lib/supabase.ts, contexts/AuthContext.tsx, app/(auth)/login.tsx, app/(auth)/register.tsx): Autenticacao OAuth2 PKCE nativa via Supabase sem novas dependencias, selecao explicita de conta Google, tratamento de cancelamento/offline, preservacao automatica de codigo de indicacao (?ref=) e fallback integral para e-mail e senha.
* [CONCLUIDO] Logout Seguro Offline-First no Rodape do Dashboard (contexts/AuthContext.tsx, app/(app)/(tabs)/index.tsx): Card discreto de sessao ativa no rodape do Dashboard com confirmacao em 1 passo, sincronizacao automatica previa quando online, alerta explicito de bloqueio de reentrada quando offline e fallback de signOut local sem travamento de rede.
* [CONCLUIDO] Hardening Pre-Beta (app/(app)/(tabs)/index.tsx, app/(auth)/login.tsx, app/(auth)/reset-password.tsx, contexts/AuthContext.tsx, lib/supabase.ts, app/_layout.tsx): Correcao de JSX nativo no modal de quilometragem divergente do CSV, botao de feedback do Beta via WhatsApp configuravel por EXPO_PUBLIC_FEEDBACK_URL e fluxo completo de recuperacao/redefinicao de senha via Supabase Auth.
* [CONCLUIDO] Banner Discreto de Instalacao PWA Pos-Login (src/utils/pwaInstall.ts, src/components/PwaInstallBanner.tsx, app/_layout.tsx, app/(app)/(tabs)/index.tsx): Captura antecipada de beforeinstallprompt na montagem do app, instalacao em 1 toque no Android/Chrome/Edge, instrucao curta para Safari/iOS, ocultacao automatica em modo standalone e persistencia de dispensa no AsyncStorage sem afetar ?ref=.
* [PENDENTE] Beta Fechado e Validacao de Mercado com motoristas reais.

## Fase 6 - Pos-Beta, Retencao e Escala [PLANEJADA]

* Gamificacao para Marketing e Engajamento: Sistema de conquistas, sequencia de dias registrando turnos/abastecimentos (streaks) e selos compartilhaveis de eficiencia/lucro para impulsionar indicacoes organicas entre motoristas.
* Gestao Avancada de Pneus e Rodizio: Controle de vida util por jogo de pneus e custo por quilometro dedicado.
* Painel Administrativo (Admin Dashboard): Visao consolidada de metricas de uso, veiculos cadastrados e conversao Pro.
* Rastreamento Avancado de Indicacoes e Mapa de Expansao: Arvore completa de compartilhamento (quem indicou quem em multiplos niveis via SQL/Admin), mapa geografico de alcance por UF/cidade em public.profiles (sem alterar o Schema v4 local) e lista nominal/mascarada no card do usuario mostrando quais indicados ja ativaram ou estao pendentes.
