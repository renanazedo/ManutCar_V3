Estamos na Etapa 5 (final) da Sprint 1.2 (Banco Local Offline-First com WatermelonDB).
Edite `app/_layout.tsx` para envolver a árvore da aplicação com o `<DatabaseProvider>` do WatermelonDB, sem quebrar a lógica atual de autenticação (`<AuthProvider>`), proteção de rotas (`useSegments` / `useRouter`) ou importação do `./global.css`.

Regras estritas:
1. Importe `DatabaseProvider` de `@nozbe/watermelondb/DatabaseProvider`.
2. Importe `database` de `@/database` (o Metro/Webpack resolverá automaticamente `database/index.web.ts` na Web e `database/index.ts` no Mobile).
3. No componente raiz (`RootLayout`), envolva `<AuthProvider>` com `<DatabaseProvider database={database}>`.
4. Mantenha todo o restante do arquivo exatamente como está.
