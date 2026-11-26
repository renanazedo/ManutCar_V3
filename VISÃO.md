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

---

> **Próximo Passo (Pergunta 4 de N):** Definir **Arquitetura de Dados Offline-First** (schema SQLite, estratégia de sync, conflitos) e **Stack de Backend** (BaaS vs Custom: Supabase vs Firebase vs Node/Postgres próprio).
