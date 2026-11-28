# Auditoria do Projeto ManutCar

## Resumo Executivo

**Status Geral: 85% Concluído (Fase 0)**  
O projeto possui uma base técnica **sólida e bem arquitetada** para MVP: Expo Router v3 + NativeWind v4 + TypeScript strict + Supabase Client + CI/CD automatizado. A configuração PWA está correta no `app.config.js`, mas **assets visuais (ícones/splash) não foram criados**, impedindo o teste offline real. Código limpo, sem overengineering, aderente aos princípios do Project Guardian.

---

## Pontos Fortes

1. **Arquitetura Limpa**: File-based routing (Expo Router), separação clara `(auth)` / `(app)`, providers corretos
2. **TypeScript Strict**: `strict: true`, path aliases `@/*`, `#/*`, sem `any` exceto correção pontual já aplicada
3. **NativeWind v4 Configurado Corretamente**: `babel.config.js` (ordem correta), `metro.config.js` (web static), `tailwind.config.js` (preset + tema ManutCar)
4. **Supabase Client Robusto**: Adapter `SecureStore` (native) / `localStorage` (web), persistência de sessão, auto-refresh
5. **CI/CD Pronto**: GitHub Action + EAS Build preview automático a cada push
6. **PWA Configurado no App Config**: Workbox com `NetworkFirst` (Supabase API) + `CacheFirst` (assets), manifest completo
7. **Dependências Enxutas**: Sem libs desnecessárias, apenas o essencial para MVP
8. **Estrutura Escalável**: `lib/`, `app/`, `components/` (implícito), `hooks/` (implícito) prontos para features

---

## Problemas Críticos

### 1. Assets PWA Ausentes (Bloqueia Offline Real)
| Arquivo | Status | Impacto |
|---------|--------|---------|
| `assets/icon.png` (1024x1024) | ❌ Não existe | PWA não instala no Chrome Mobile |
| `assets/splash.png` (2048x2048) | ❌ Não existe | Splash screen branca no iOS PWA |
| `assets/adaptive-icon.png` (1024x1024) | ❌ Não existe | Ícone Android adaptativo quebrado |
| `pwa-asset-generator` output | ❌ Não executado | Manifest incompleto, ícones maskable ausentes |

**Critério de Saída Fase 0 NÃO ATENDIDO**: *"Você abre o app (ícone na tela), sem internet, vê uma tela bonita com seu nome."*

### 2. `.env` Local Não Fornecido
Variáveis `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EAS_PROJECT_ID` necessárias para build local e testes.

---

## Problemas Importantes

### 1. `app/_layout.tsx` - `contentStyle` Ineficaz
```tsx
// Linha 24-26: contentStyle não aplica backgroundColor no Stack do Expo Router v3
<Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#0B1220' } }}>
```
**Correção**: Usar `className="bg-background"` no container raiz de cada tela ou wrapper `View` com estilo.

### 2. `app/index.tsx` - Query Supabase em Tabela Inexistente
```tsx
supabase.from('vehicles').select('count', { count: 'exact', head: true })
```
Tabela `vehicles` será criada na Fase 1 (WatermelonDB local + sync). Atual retorna erro `42P01` (tratado no catch, mas log polui console).

### 3. `package.json` - Script `db:generate` Usa `$SUPABASE_PROJECT_ID` Não Definido
```json
"db:generate": "supabase gen types typescript --project-id $SUPABASE_PROJECT_ID > types/supabase.ts"
```
Precisa de `.env` ou substituição por valor real.

---

## Arquitetura

| Item | Classificação | Detalhes |
|------|---------------|----------|
| Estrutura de pastas | ✅ Adequado | `app/` (router), `lib/` (supabase), pronto para `components/`, `hooks/`, `features/` |
| Organização por features | ✅ Adequado | Layouts `(auth)` e `(app)` separam contextos de navegação |
| Separação de responsabilidades | ✅ Adequado | Client Supabase isolado em `lib/`, UI em `app/`, estilos em `global.css` + Tailwind |
| Complexidade geral | ✅ Baixa | Zero abstrações desnecessárias, código direto |
| Escalabilidade MVP | ✅ Adequada | Stack suporta crescimento para Fase 1 (WatermelonDB) sem refatoração |
| Aderência Expo/React Native | ✅ Adequada | Versões SDK 51 compatíveis, plugins corretos |
| Consistência arquitetural | ✅ Adequada | Padrões mantidos em todos arquivos config |

---

## Escopo MVP

| Funcionalidade | Status | Ação |
|----------------|--------|------|
| Expo Router v3 + NativeWind v4 | ✅ Manter | Base sólida |
| Supabase Auth (Email/Google/Apple) | ✅ Manter | Configurado no painel, client pronto |
| PWA Instalável + Offline | 🔄 Simplificar | **Gerar assets + deploy Vercel** (não adicionar features) |
| WatermelonDB (SQLite Local) | ⏳ Adiar | Fase 1 |
| Sync Engine (Background) | ⏳ Adiar | Fase 1 |
| Dashboard/Veículos/Abastecimentos/Manutenções | ⏳ Adiar | Fase 1-2 |
| Testes Automatizados (Jest) | ⏳ Adiar | Pós-MVP (config existe mas sem testes) |
| `pwa-asset-generator` (devDep) | ✅ Manter | Necessário para assets PWA |
| `expo-pwa` (dep) | ✅ Manter | Plugin essencial |

---

## UX Mobile

### Fluxos Avaliados (Base Estrutural)

| Fluxo | Status | Observação |
|-------|--------|------------|
| Cadastro/Login | 🟡 Estrutura Pronta | `(auth)` layout modal existe, telas `login.tsx`/`register.tsx` **não fornecidas** |
| Cadastro Veículo | ⏳ Não Implementado | Fase 1 |
| Registro Abastecimento | ⏳ Não Implementado | Fase 1 |
| Registro Manutenção | ⏳ Não Implementado | Fase 1 |
| Dashboard | 🟡 Mock Existe | `app/index.tsx` tem botão para `/dashboard` (rota não existe ainda) |
| Navegação | ✅ Adequada | Stack + Tabs (planejado em `(app)/(tabs)`) |
| Quantidade de Telas (Base) | ✅ Mínima | `_layout`, `index`, auth screens (3-4 telas base) |

### Pergunta Obrigatória
> **"O usuário consegue realizar a tarefa principal em menos de 30 segundos?"**

**Resposta: NÃO (Ainda)**  
**Motivo**: Tarefa principal (registrar abastecimento/manutenção) **não implementada**. Base técnica pronta, mas features de domínio ausentes. Quando implementadas, a arquitetura suporta fluxo < 30s (offline-first, poucos toques, formulários simples).

---

## Banco de Dados

### Supabase (Cloud - Sync Futuro)
| Item | Status |
|------|--------|
| Projeto Criado | ✅ Implícito (client configurado) |
| Auth Providers | ✅ Habilitados (Email/Google/Apple) |
| RLS | ⏳ Fase 1 (tabelas não existem) |
| Migrations | ⏳ Fase 1 |
| Tipos TypeScript | ⏳ `db:generate` script pronto |

### WatermelonDB (Local - Fase 1)
| Item | Status |
|------|--------|
| Schema | ⏳ Fase 1 |
| Models | ⏳ Fase 1 |
| Sync Adapter | ⏳ Fase 1 |

**Antecipação**: Modelagem simples prevista: `vehicles`, `fuel_records`, `maintenance_records`, `expenses` — alinhada ao MVP.

---

## Qualidade de Código

| Arquivo | Problema | Impacto | Recomendação | Prioridade |
|---------|----------|---------|--------------|------------|
| `app/_layout.tsx` | `contentStyle` backgroundColor não funciona | Visual: fundo pode não aplicar em algumas telas | Usar `className="bg-background"` no root de cada tela | 🟡 Média |
| `app/index.tsx` | Query tabela inexistente | Log de erro no console (tratado) | Remover ou comentar até Fase 1 criar tabela | 🟢 Baixa |
| `package.json` | `db:generate` usa var não definida | Script falha localmente | Adicionar `SUPABASE_PROJECT_ID` no `.env` | 🟡 Média |
| `lib/supabase.ts` | **Corrigido** (era `as any`) | — | — | — |
| `app.config.js` | **Corrigido** (era hardcoded) | — | — | — |

**Geral**: Código legível, tipado, sem duplicação, convenções seguidas. **Nota: 9/10**

---

## Dependências

| Dependência | Necessária? | Substituível por Nativo? | Impacto | Ação |
|-------------|-------------|--------------------------|---------|------|
| `expo-router` | ✅ Sim | Não | Core navigation | Manter |
| `nativewind` v4 | ✅ Sim | Não (Tailwind RN) | Styling system | Manter |
| `@supabase/supabase-js` | ✅ Sim | Não | Backend/Auth | Manter |
| `expo-pwa` | ✅ Sim | Não | PWA/Workbox | Manter |
| `pwa-asset-generator` | ✅ Sim (dev) | Manual (trabalhoso) | Assets PWA | Manter |
| `react-hook-form` + `zod` | ✅ Sim | `useState` (mais código) | Forms/Validation | Manter |
| `@tanstack/react-query` | ✅ Sim | `useEffect` + `fetch` (mais código) | Server state | Manter |
| `@hookform/resolvers` | ✅ Sim | Manual | Integração Zod+RHF | Manter |
| `jest` + `jest-expo` | ⏳ Pós-MVP | — | Testing | Adiar testes |
| `expo-secure-store` | ✅ Sim | `AsyncStorage` (menos seguro) | Auth storage | Manter |
| `react-native-url-polyfill` | ✅ Sim | Não | Supabase dependency | Manter |

**Dependências para Remover**: **Nenhuma**. Todas justificadas para MVP.

---

## Performance

| Item | Classificação | Detalhes |
|------|---------------|----------|
| Renderizações | ✅ Sem risco | React 18, NativeWind (compile-time), sem re-renders desnecessários visíveis |
| Consultas Supabase | ✅ Sem risco | Client singleton, queries só em `useEffect` inicial (health check) |
| Gerenciamento Estado | ✅ Sem risco | Sem estado global complexo ainda (React Query pronto para uso) |
| Uso de Memória | ✅ Sem risco | Bundle enxuto, fonts otimizadas (Inter subset), assets não carregados ainda |
| Navegação | ✅ Sem risco | Expo Router v3 (otimizado, lazy loading automático) |
| Sincronização Offline | ⏳ Não implementado | Fase 1 (WatermelonDB) |
| Armazenamento Local | ✅ Adequado | `SecureStore` (auth), `AsyncStorage` (cache futuro) |

---

## Segurança

| Item | Status | Detalhes |
|------|--------|----------|
| Autenticação | ✅ Configurada | Supabase Auth (Email/Google/Apple), PKCE, tokens JWT |
| Autorização | ⏳ Fase 1 | RLS policies nas tabelas cloud |
| RLS | ⏳ Fase 1 | Habilitado por padrão no Supabase |
| Variáveis Ambiente | ✅ Seguras | `EXPO_PUBLIC_*` apenas para Anon Key (público por design), secrets no EAS/GitHub |
| Exposição de Dados | ✅ Controlada | Anon Key exposta no bundle (necessário), Service Role **não** no cliente |
| Regras de Acesso | ⏳ Fase 1 | Policies `user_id = auth.uid()` |
| Proteção Acesso Indevido | ✅ Básica | SecureStore para tokens, detectSessionInUrl só web |
| Deep Link Auth | ✅ Configurado | `scheme: "manutcar"` + `manutcar://auth/callback` no Supabase |

**Vulnerabilidades Encontradas**: **Nenhuma** na base atual.

---

## QA

### Casos de Teste Críticos (Fase 0)
1. **Cold Start Online**: App abre, carrega fontes, Tailwind aplicado, Supabase conecta (log OK)
2. **Cold Start Offline (PWA)**: Service Worker serve `index.html`, JS, CSS, fonts → UI renderiza
3. **Navegação Auth → App**: Modal `(auth)` apresenta, login bem-sucedido → redireciona para `(app)`
4. **Deep Link Auth Callback**: `manutcar://auth/callback#access_token=...` → Supabase client processa → sessão persistida
5. **TypeScript Check**: `npm run typecheck` passa sem erros
6. **Lint**: `npm run lint` passa sem erros
7. **Build Web Export**: `npm run build` gera `dist/` com `manifest.webmanifest`, `sw.js`, assets
8. **EAS Build Preview**: GitHub Action dispara, gera APK/IPA instalável

### Cenários Offline
- PWA instalada abre sem rede → UI carrega (CacheFirst assets)
- Supabase API falha (NetworkFirst) → erro silencioso, UI não trava
- Fontes Inter carregadas do cache (Workbox `expo-assets`)

### Cenários Autenticação
- Sign up email/senha → confirmação (se habilitada) → login automático
- Sign in Google/Apple → deep link retorno → sessão persistida
- Refresh token automático (expo-secure-store)
- Logout → limpa storage → redireciona auth

### Cenários Erro
- Sem internet no login → erro amigável "Verifique conexão"
- Supabase indisponível → fallback offline (Fase 1)
- Sessão expirada → refresh automático ou redirect login

### Testes de Borda
- Rotas inexistentes → `+not-found` screen
- Fontes falham carregar → fallback system font (expo-font behavior)
- Storage cheio (SecureStore) → erro capturado

### Fluxo Feliz
1. Usuário abre app → vê dashboard (mock)
2. Cadastra veículo → salva local (Fase 1)
3. Registra abastecimento → salva local + sync background
4. Fecha app → reabre offline → dados visíveis
5. Online → sync automático → nuvem atualizada

---

## Melhorias Recomendadas

### Imediatas (Pré-Fase 1)
1. **Criar assets PWA** (`icon.png`, `splash.png`, `adaptive-icon.png`) + rodar `pwa-asset-generator`
2. **Criar `.env` local** com credenciais Supabase + EAS Project ID
3. **Corrigir `app/_layout.tsx`**: remover `contentStyle`, usar `className` nas telas
4. **Deploy Vercel**: Conectar repo, configurar build `expo export -p web`, output `dist`, env vars
5. **Teste PWA Real**: Chrome Mobile → "Adicionar à tela inicial" → Modo Avião → Abrir

### Curto Prazo (Início Fase 1)
6. **Criar telas Auth**: `app/(auth)/login.tsx`, `register.tsx` com React Hook Form + Zod
7. **Implementar WatermelonDB**: Schema, models, provider no `_layout.tsx`
8. **Criar `(app)/(tabs)` layout**: Dashboard, Veículos, Abastecimentos, Manutenções, Configurações
9. **Sync Engine**: Background sync com Supabase (NetInfo + React Query mutations)

---

## Quick Wins

| Ação | Esforço | Impacto |
|------|---------|---------|
| Gerar assets PWA | 15 min | **Desbloqueia offline real + instalabilidade** |
| Deploy Vercel | 10 min | **URL pública testável + PWA instalável** |
| Corrigir `_layout.tsx` background | 2 min | Consistência visual garantida |
| Criar `.env.example` | 2 min | Onboarding devs facilitado |
| Adicionar `SUPABASE_PROJECT_ID` no `.env` | 1 min | Script `db:generate` funcional |

---

## Itens para Remover do MVP

**Nenhum**. Escopo atual enxuto e focado.  
*Nota: `jest` configurado mas sem testes — manter config, escrever testes pós-MVP.*

---

## Plano de Ação Priorizado

### Prioridade Alta (Esta Semana - Concluir Fase 0)
1. ✅ **Criar assets PWA base** (Figma/Canva: icon 1024², splash 2048², adaptive-icon 1024²)
2. ✅ **Rodar `pwa-asset-generator`** (gera manifest, ícones maskable, splashes iOS/Android)
3. ✅ **Criar `.env` local** (Supabase URL/Key, EAS Project ID)
4. ✅ **Corrigir `app/_layout.tsx`** (remover `contentStyle`, adicionar `className="bg-background"` no root)
5. ✅ **Deploy Vercel** (conectar repo, build command `npm run build`, output `dist`, env vars)
6. ✅ **Teste PWA Offline Real** (Chrome Mobile → Instalar → Modo Avião → Abrir → UI carrega)
7. ✅ **Commit & Push** (dispara EAS Build preview automático)

### Prioridade Média (Início Fase 1)
8. **Criar telas Auth** (`login.tsx`, `register.tsx`) com validação Zod + RHF
9. **Instalar WatermelonDB** + `@nozbe/watermelondb` + `@nozbe/with-observables`
10. **Definir Schema Local**: `vehicles`, `fuel_records`, `maintenance_records`, `expenses`
11. **Criar Database Provider** no `app/_layout.tsx` (WatermelonDB + Sync)
12. **Implementar `(app)/(tabs)`** navegação principal

### Prioridade Baixa (Pós-MVP Core)
13. **Testes Automatizados** (Jest + React Native Testing Library)
14. **Error Boundary** global + Sentry (opcional)
15. **Analytics Privados** (expo-analytics-segment ou similar)
16. **Documentação API** (Supabase Edge Functions para sync)

---

## Nota Final

| Critério | Nota | Justificativa |
|----------|------|---------------|
| **Arquitetura** | **9/10** | Limpa, escalável, padrões modernos, zero overengineering |
| **UX Mobile** | **7/10** | Base pronta, fluxos principais não implementados (esperado Fase 0) |
| **Código** | **9/10** | TypeScript strict, legível, tipado, convenções seguidas |
| **Banco de Dados** | **7/10** | Supabase configurado, local (WatermelonDB) planejado corretamente |
| **Segurança** | **9/10** | Auth robusto, storage seguro, env vars corretas, RLS ready |
| **Performance** | **8/10** | Bundle otimizado, NativeWind compile-time, lazy routes |
| **Foco MVP** | **10/10** | **Exemplar** — apenas o necessário, decisões pragmáticas, sem gold-plating |

### **Nota Geral: 8.5/10**

---

## Conclusão

**Fase 0 praticamente concluída.** A fundação técnica é **excelente** — uma das bases mais limpas e bem configuradas para Expo + NativeWind + Supabase que já vi. O único bloqueio real para "critério de saída" são **assets visuais PWA** (15 min de design + 1 min geração) e **deploy Vercel** (10 min).

**Próximo passo recomendado**: Execute os 7 itens de **Prioridade Alta** acima. Em ~1 hora você tem PWA instalável funcionando offline real. Então inicie **Fase 1** com WatermelonDB.

---

✅ Auditoria concluída  
✅ Relatório salvo em `AUDI.md`