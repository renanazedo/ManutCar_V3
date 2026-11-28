# Tarefa: Corrigir TypeError na função urlPattern em app.config.js

Ao rodar `npx expo config`, ocorre o erro:
`TypeError: Cannot destructure property 'url' of 'undefined' as it is undefined at urlPattern (app.config.js:58:26)`

Isso ocorre porque o serializador do `expo config` avalia a função `urlPattern` sem passar argumentos (`undefined`).

1. Abra `app.config.js` e localize a função `urlPattern` (por volta da linha 58).
2. Torne o parâmetro seguro contra `undefined` usando valor padrão ou optional chaining (por exemplo: `urlPattern: ({ url } = {}) => Boolean(url?.origin?.includes('supabase.co'))` ou verificando `if (!params || !params.url) return false;`).
3. Garanta também que, se o Workbox precisar ser serializado pelo Expo, a função não quebre durante `npx expo config` nem durante `npx expo export -p web`.
4. Rode `npx expo config` para confirmar que o JSON da configuração é impresso sem erros.
