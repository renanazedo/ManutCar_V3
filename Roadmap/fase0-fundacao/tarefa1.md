# Tarefa: Corrigir layout, limpar logs de erro e configurar template de ambiente

Realize as seguintes alterações na base do projeto:

1. **Corrigir `app/_layout.tsx`**:
   - Remova a propriedade `contentStyle: { backgroundColor: '#0B1220' }` das `screenOptions` do `<Stack>`, pois ela não tem efeito no Expo Router v3.
   - Garanta que o container raiz de cada tela (incluindo `app/index.tsx`) utilize a classe Tailwind `className="flex-1 bg-background"` (ou envolva o Stack em uma `View` com `className="flex-1 bg-background"`).

2. **Limpar query inexistente em `app/index.tsx`**:
   - Localize a consulta `supabase.from('vehicles').select('count', { count: 'exact', head: true })`.
   - Comente essa chamada temporariamente com uma nota `// TODO: Descomentar na Fase 1 após criar a tabela vehicles` para evitar o erro `42P01` no console durante os testes da Fase 0.

3. **Configurar variáveis de ambiente**:
   - Crie um arquivo `.env.example` na raiz do projeto contendo as chaves necessárias sem valores sensíveis:
     ```env
     EXPO_PUBLIC_SUPABASE_URL=
     EXPO_PUBLIC_SUPABASE_ANON_KEY=
     EAS_PROJECT_ID=
     SUPABASE_PROJECT_ID=
     ```
   - Verifique se `.env` está devidamente listado no `.gitignore`. Se não estiver, adicione-o.

Ao finalizar, rode `npm run typecheck` e `npm run lint` para garantir que não há erros de tipagem ou formatação.
