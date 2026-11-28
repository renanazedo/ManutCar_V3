# Tarefa: Gerar assets visuais base (placeholder) e rodar pwa-asset-generator

Precisamos desbloquear a instalação do PWA e o teste offline gerando os assets obrigatórios.

1. **Criar imagens base provisórias**:
   - Crie um script temporário (usando Node.js com `sharp` ou `jimp`, ou Python com `Pillow`) para gerar três imagens PNG sólidas com a cor de fundo `#0B1220` e um elemento visual simples no centro (ex: um círculo ou texto/ícone representando "MC" em cor de destaque):
     - `assets/icon.png` (1024x1024)
     - `assets/adaptive-icon.png` (1024x1024)
     - `assets/splash.png` (2048x2048)
   - Execute o script para criar os arquivos na pasta `assets/` e depois apague o script temporário.

2. **Executar o gerador de assets PWA**:
   - Verifique no `package.json` ou `app.config.js` como o `pwa-asset-generator` e o `expo-pwa` estão configurados.
   - Execute o comando `npx pwa-asset-generator` apontando para `assets/icon.png` (e/ou `assets/splash.png`) para gerar os ícones `maskable`, favicons e splash screens exigidos pelo manifesto web.

3. **Validar Build Web**:
   - Rode `npm run build` (ou `npx expo export -p web`) e confirme se a pasta `dist/` foi gerada contendo `manifest.webmanifest`, `sw.js` e os novos ícones.
