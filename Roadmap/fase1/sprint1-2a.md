Estamos na Etapa 1 da Sprint 1.2 (Banco Local Offline-First com WatermelonDB).
Configure o suporte a decorators sem alterar nenhuma configuração existente do NativeWind v4, Expo Router ou aliases:

1. No `tsconfig.json`: adicione `"experimentalDecorators": true` dentro de `compilerOptions`.
2. No `babel.config.js`: adicione `["@babel/plugin-proposal-decorators", { "legacy": true }]` no array `plugins` (mantendo os presets atuais intactos e garantindo que, caso exista `react-native-reanimated/plugin`, ele permaneça como último item de `plugins`).

Faça apenas essas alterações.
