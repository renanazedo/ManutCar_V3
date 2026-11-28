Crie a estrutura inicial da Sprint 1.1 (Supabase + Auth) para o ManutCar_V3 usando Expo Router v3, TypeScript strict e NativeWind:

1. Crie `supabase/migrations/001_initial_schema.sql` com as tabelas `vehicles`, `fuel_records` e `maintenance_records` contendo `id` (uuid primary key), `user_id` (uuid references auth.users not null), campos de domínio (placa, modelo, marca, ano, odômetro atual; data, litros, valor_total, preco_litro, tanque_cheio, odômetro; tipo_servico, valor, odômetro, proxima_troca_km, observacoes), além de `created_at`, `updated_at` e `deleted_at` (para sync) e políticas RLS completas (`auth.uid() = user_id`).
2. Crie `src/lib/supabase.ts` configurando o `createClient` com `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY`, usando `@react-native-async-storage/async-storage` para persistir a sessão.
3. Crie um `AuthProvider` em `src/contexts/AuthContext.tsx` e as telas `app/(auth)/login.tsx` e `app/(auth)/register.tsx` estilizadas com NativeWind (dark mode limpo), com validação básica e tratamento de erro.
4. Atualize `app/_layout.tsx` para proteger as rotas autenticadas em `app/(app)/` e redirecionar usuários deslogados para `/(auth)/login`.
