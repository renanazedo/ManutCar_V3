Finalize a Sprint 1.1 (Supabase Auth + Proteção de Rotas) respeitando a estrutura exata da pasta `app/`:

1. Em `lib/supabase.ts`, garanta que o cliente Supabase use `@react-native-async-storage/async-storage` apenas quando `typeof window !== 'undefined'`, evitando erro de SSR no build estático (`npx expo export -p web`).
2. Crie `contexts/AuthContext.tsx` na raiz do projeto (acessível via `@/contexts/AuthContext`) exportando `AuthProvider` e `useAuth` com `session`, `user`, `loading`, `signIn(email, password)`, `signUp(email, password)` e `signOut()`, escutando `supabase.auth.onAuthStateChange`.
3. Em `app/_layout.tsx`, atualize o import para `@/contexts/AuthContext` e ajuste o redirecionamento: se `!session` e `segments !== '(auth)'`, redirecione para `/(auth)/login`; se `session` existir e `segments === '(auth)'` ou `segments.length === 0`, redirecione para `/(app)/(tabs)`.
4. Complete `app/(auth)/login.tsx` e `app/(auth)/register.tsx` com NativeWind v4 (`bg-background`, `bg-surface`, `border-border`, `text-text`, `text-textSecondary`), navegação entre login e cadastro, loading no botão e feedback de erro em português.
5. Simplifique `app/index.tsx` para mostrar apenas um `ActivityIndicator` centralizado sobre `bg-background`.
6. Em `app/(app)/(tabs)/index.tsx`, adicione no topo um cabeçalho mostrando o e-mail do usuário logado (`user?.email`) e um botão "Sair" (`signOut`) para validarmos o fluxo completo.
