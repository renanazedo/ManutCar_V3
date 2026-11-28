# Tarefa: Implementar telas de Login e Cadastro com React Hook Form + Zod

Crie os fluxos de autenticação dentro do grupo `app/(auth)/` seguindo o padrão visual do projeto (NativeWind v4, tema escuro `bg-background`).

1. **Validação com Zod**:
   - Crie um schema de validação (pode ser em `lib/validations/auth.ts` ou dentro das telas) para:
     - **Login**: `email` (e-mail válido) e `password` (mínimo 6 caracteres).
     - **Cadastro**: `name` (mínimo 2 caracteres), `email` e `password` (mínimo 6 caracteres).

2. **Tela de Login (`app/(auth)/login.tsx`)**:
   - Utilize `react-hook-form` com `@hookform/resolvers/zod`.
   - Campos de E-mail e Senha com exibição clara de mensagens de erro de validação.
   - Integre com `supabase.auth.signInWithPassword`.
   - Adicione estado de carregamento (loading) no botão de submit, tratamento de erro amigável (ex: "Verifique sua conexão ou credenciais") e um link/botão para navegar para `/register`.
   - Em caso de sucesso, redirecione para a rota principal do app.

3. **Tela de Cadastro (`app/(auth)/register.tsx`)**:
   - Utilize `react-hook-form` com `@hookform/resolvers/zod`.
   - Integre com `supabase.auth.signUp` passando o nome nos `options.data`.
   - Adicione feedback visual de sucesso/erro e link para voltar ao `/login`.

4. **Verificação**:
   - Rode `npm run typecheck` para validar a tipagem estrita do TypeScript.
