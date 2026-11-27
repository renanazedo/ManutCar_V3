# Fase 1 — Core Offline: "O Caderno Inteligente" (Semanas 3-6)
**Objetivo:** Registrar abastecimento em 15s, ver gráfico de consumo, tudo **100% local (SQLite)**.

| Sprint | Entregável Técnico | Valor para Você (Motorista) |
| :--- | :--- | :--- |
| **1.1** | **WatermelonDB + LokiJS Adapter** (Schema: `vehicles`, `fuel_records`) | Banco robusto no celular. Não perde dado se app fechar. |
| **1.2** | **Tela "Garagem"** → Cadastra 1 veículo (Placa, Modelo, Ano, Km Atual) | Base para tudo. Km inicial = referência do 1º abastecimento. |
| **1.3** | **Modo Rápido Abastecimento** (Bottom Sheet: **Km + Litros + Valor Total** → Salva) | **Core UX.** 3 campos, teclado numérico, GPS opcional (posto), data/hora auto. |
| **1.4** | **Dashboard Offline** → Cards: **Consumo Médio (km/L), Custo/km, Gasto Mês, Próxima Troca (km)** | Você *vê* o lucro/prejuízo na hora. Gráficos simples (`react-native-svg-charts`). |
| **1.5** | **Histórico + Edição/Exclusão** (Swipe actions) | Errou o posto? Corrige em 2 taps. |
| **1.6** | **Exportar CSV** (Share Sheet → WhatsApp/Email/Drive) | Backup manual imediato. "Me manda a planilha pro contador". |

> **Critério de Saída:** Você roda 2 semanas **só com isso**. Registra tudo no posto, offline, vê os gráficos, exporta CSV. **Se não amar a UX, a gente refaz aqui — barato.**
