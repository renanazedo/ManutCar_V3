Corrija o bug na tela `app/(auth)/register.tsx` (e verifique `app/(auth)/login.tsx`) onde os campos de cadastro exibem erro de validação mesmo quando preenchidos corretamente:

1. Verifique como os inputs (`TextInput` ou `Controller` do react-hook-form) estão capturando o valor digitado: no React Native / Web, garanta que `onChangeText={(text) => ...}` receba diretamente a string (e não `onChange` que passa um SyntheticEvent no navegador).
2. Faça `trim()` no e-mail antes de validar e enviar ao Supabase, e use uma validação simples e confiável (ex.: e-mail contendo `@` e `.`, senha com no mínimo 6 caracteres, e confirmação de senha igual à senha se houver esse campo).
3. Garanta que os erros de campo sejam limpos assim que o usuário digitar novamente e que, ao submeter com dados válidos, o `signUp` de `@/contexts/AuthContext` seja chamado sem bloqueios.
