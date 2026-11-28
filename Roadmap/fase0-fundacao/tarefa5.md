# Tarefa: Criar estrutura de navegação por abas em app/(app)/(tabs)

Estruture a área logada do aplicativo focando em registros rápidos (menos de 30 segundos).

1. **Layout de Abas (`app/(app)/(tabs)/_layout.tsx`)**:
   - Configure um `<Tabs>` do Expo Router com tema escuro (`bg-background`), ícones limpos (usando `@expo/vector-icons` já incluso no Expo) e 4 abas principais:
     - `index.tsx` (Dashboard / Resumo)
     - `vehicles.tsx` (Meus Veículos)
     - `fuel.tsx` (Abastecimentos)
     - `maintenance.tsx` (Manutenções)

2. **Telas Base**:
   - Crie cada uma das 4 telas com layout limpo em NativeWind (`className="flex-1 bg-background p-4"`), cabeçalho claro e um botão de ação rápida (FAB ou botão de destaque no topo) preparado para abrir o formulário de novo registro.
   - Atualize o botão mock existente em `app/index.tsx` para apontar corretamente para a nova rota do dashboard dentro de `(app)/(tabs)`.

3. **Validação**:
   - Execute `npm run typecheck` e `npm run lint`.
