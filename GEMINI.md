# ManutCar V3 - Diretrizes e Convenções do Projeto

## Filosofia do Projeto

O projeto segue filosofia MVP estrita.

### Prioridades
1. Simplicidade
2. Rapidez de entrega
3. Código legível
4. UX Mobile de alta conversão (poucos toques, offline-first)
5. Manutenção fácil

### Regras de Engenharia
- Evitar dependências desnecessárias.
- Evitar abstrações prematuras e arquitetura enterprise/corporativa.
- Preferir funcionalidades nativas do Expo e código explícito.
- **TypeScript Obrigatório:** Sempre utilizar tipagem estrita; não executar `npx tsc --noEmit`, `git commit` ou `git push` automaticamente (o usuário roda no terminal, salvo solicitação explícita).
- **Comandos de Commit:** Sempre que uma alteração estiver liberada para commit, disponibilizar ao final da resposta um bloco pronto para copiar e colar com `npx tsc --noEmit`, `git add`, `git commit` e `git push` (compatível com PowerShell 5.1, sem `&&`), adicionando sempre ao final da mensagem do commit o sufixo `- Antigravity - DD/MM - HH:MM` com a data e hora atuais.
- **Documentação de Fases:** O arquivo `fases.md` **não deve conter emojis**.
- Se houver duas soluções possíveis, escolher sempre a mais simples.

### Escopo de Busca
- Não vasculhar pastas de dependências, build, cache ou ferramentas auxiliares (`node_modules/`, `.expo/`, `dist/`, `web-build/`, `.eas/`, `coverage/`, `.venv/`, `.aider*`, `.git/`).
- Priorizar buscas no código ativo (`app/`, `src/`, `database/`, `contexts/`, `lib/`, `constants/`, `utils/`).

### Seleção Dinâmica de Skills
- A cada tarefa, antes de decidir ou editar código, analisar o contexto do prompt e carregar (`read_file`) a skill mais adequada em `.gemini/skills/<nome>/SKILL.md`:
  - `project-guardian`: decisões de escopo, arquitetura, dependências ou alteração de schema.
  - `product-manager`: definição de novas funcionalidades, quebra de tarefas e critérios de aceite de MVP.
  - `mobile-specialist`: UX mobile, fluxos de tela, formulários, redução de toques e usabilidade.
  - `expo-architect`: implementação/refatoração em React Native, Expo Router, NativeWind v2, WatermelonDB e TypeScript.
  - `supabase-architect`: banco remoto PostgreSQL, RLS, Auth, sync (`database/sync.ts`), migrations e Edge Functions.
  - `senior-code-reviewer`: revisão de código, legibilidade, tipagem estrita e qualidade final.
  - `qa-tester`: validação de fluxos, casos de borda, offline/online, falhas de conexão e erros de auth.

---

## Contexto do Produto (ManutCar V3)

Objetivo: Permitir ao proprietário de veículo controlar de forma simples e rápida:
- Abastecimentos (`database/models/FuelRecord.ts`, `app/(app)/(tabs)/fuel.tsx`)
- Manutenções (`database/models/MaintenanceRecord.ts`, `app/(app)/(tabs)/maintenance.tsx`)
- Despesas e Ganhos (`database/models/DailyEarning.ts`, `app/(app)/(tabs)/earnings.tsx`)
- Quilometragem e Veículos (`database/models/Vehicle.ts`, `app/(app)/(tabs)/vehicles.tsx`)

### Princípios Técnicos e Arquiteturais
- **Mobile First & Offline First:** Arquitetura híbrida utilizando **WatermelonDB** para persistência local offline-first e sincronização com **Supabase** (`database/sync.ts`, `database/index.ts`, `contexts/SyncContext.tsx`).
- **Schema v4 Congelado:** O esquema de banco de dados (`database/schema.ts`) está na versão 4 (congelado). Alterações estruturais requerem cautela extrema e versionamento via `database/migrations.ts`.
- **Stack Tecnológica:**
  - React Native / Expo (Expo Router em `app/`)
  - NativeWind v2 (`app/global.css`, `tailwind.config.js`)
  - Supabase (Backend, Auth em `contexts/AuthContext.tsx`, `lib/supabase.ts`)
  - Utilitários e Parsers em `src/utils/`
