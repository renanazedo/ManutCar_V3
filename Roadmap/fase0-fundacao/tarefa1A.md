# Tarefa 1 (Atualizada): Corrigir app.config.js, layout, logs e .env.example

Realize as seguintes alterações na base do projeto:

1. **Corrigir `app.config.js`**:
   - Remova `"expo-pwa"` do array `plugins` no `app.config.js`, pois ele não exporta uma função de Config Plugin do Expo (`PluginError: Package "expo-pwa" does not contain a valid config plugin`), mantendo intactas as configurações de `web` / PWA / Workbox já existentes.

2. **Corrigir `app/_layout.tsx`**:
   - Remova a propriedade `contentStyle: { backgroundColor: '#0B1220' }` das `screenOptions` do `<Stack>`.
   - Garanta que o container raiz utilize `className="flex-1 bg-background"`.

3. **Limpar query inexistente em `app/index.tsx`**:
   - Comente temporariamente a chamada `supabase.from('vehicles').select('count', { count: 'exact', head: true })` com uma nota `// TODO: Descomentar na Fase 1 após criar a tabela vehicles`.

4. **Criar `.env.example`**:
   - Crie o arquivo `.env.example` na raiz com as chaves `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EAS_PROJECT_ID` e `SUPABASE_PROJECT_ID` vazias, e confirme que `.env` está no `.gitignore`.

Ao finalizar, rode `npx expo config`, `npm run typecheck` e `npm run lint` para validar que tudo passa sem erros.
