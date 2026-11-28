# Tarefa 2: Gerar assets visuais base (placeholder), ajustar Workbox e validar build PWA

Precisamos desbloquear a instalação do PWA e o teste offline gerando os assets obrigatórios.

1. **Corrigir `urlPattern` do Workbox no `app.config.js`**:
   - No `web.workbox.runtimeCaching`, substitua as funções `urlPattern` (que viram `false`/`undefined` ao serem serializadas pelo Expo) por expressões regulares (`RegExp`) válidas:
     - Para `supabase-api`: `/^https:\/\/.*\.supabase\.co\/.*/i`
     - Para `expo-assets`: `/\.(?:png|jpg|jpeg|svg|gif|webp|woff2?|ttf|eot)$/i`

2. **Criar imagens base provisórias**:
   - Crie um script temporário (usando Python com `Pillow` ou Node.js com `sharp`/`jimp`) para gerar três imagens PNG sólidas com a cor de fundo `#0B1220` e um elemento visual simples no centro (ex: um círculo azul `#1E3A8A` ou texto "MC" em branco):
     - `assets/icon.png` (1024x1024)
     - `assets/adaptive-icon.png` (1024x1024)
     - `assets/splash.png` (2048x2048)
   - Execute o script para criar os arquivos na pasta `assets/` e depois apague o script temporário.

3. **Executar o gerador de assets PWA**:
   - Verifique no `package.json` como o `pwa-asset-generator` está configurado e execute `npx pwa-asset-generator` apontando para `assets/icon.png` para gerar os ícones `maskable`, favicons e splash screens exigidos pelo manifesto web.

4. **Validar Build Web**:
   - Rode `npm run build` (ou `npx expo export -p web`) e confirme se a pasta `dist/` foi gerada sem erros.
