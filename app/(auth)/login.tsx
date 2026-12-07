import React from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Image, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';

const GOOGLE_ICON_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>'
  );

const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'E-mail é obrigatório')
    .refine((val) => val.trim().includes('@') && val.trim().includes('.'), 'E-mail inválido'),
  password: z.string().min(6, 'Senha deve ter pelo menos 6 caracteres'),
});

type LoginInput = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, signInWithGoogle, resetPasswordForEmail, oauthError, clearOAuthError } = useAuth();
  const [loading, setLoading] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [showResetForm, setShowResetForm] = React.useState(false);
  const [resetEmail, setResetEmail] = React.useState('');
  const [resetLoading, setResetLoading] = React.useState(false);
  const [resetError, setResetError] = React.useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = React.useState<string | null>(null);

  const isBusy = loading || googleLoading;
  const displayError = authError ?? oauthError;

  const {
    control,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const handleOpenResetForm = () => {
    setResetEmail(getValues('email').trim());
    setResetError(null);
    setResetSuccess(null);
    setAuthError(null);
    clearOAuthError();
    setShowResetForm(true);
  };

  const handleRequestPasswordReset = async () => {
    const trimmed = resetEmail.trim();
    if (!trimmed.includes('@') || !trimmed.includes('.')) {
      setResetError('Informe um e-mail válido.');
      return;
    }

    setResetLoading(true);
    setResetError(null);
    setResetSuccess(null);

    try {
      const { error } = await resetPasswordForEmail(trimmed);
      if (error) {
        setResetError(error.message || 'Não foi possível enviar o link de recuperação.');
        return;
      }
      setResetSuccess(
        'Se existir uma conta com este e-mail, enviamos um link de redefinição. Verifique também a caixa de spam.'
      );
    } catch {
      setResetError('Não foi possível enviar o link de recuperação.');
    } finally {
      setResetLoading(false);
    }
  };

  const onSubmit = async (data: LoginInput) => {
    setLoading(true);
    setAuthError(null);
    clearOAuthError();

    try {
      const trimmedEmail = data.email.trim();
      const { error } = await signIn(trimmedEmail, data.password);

      if (error) {
        setAuthError(error.message || 'Verifique sua conexão ou credenciais');
        return;
      }

      router.replace('/(app)/(tabs)');
    } catch {
      setAuthError('Verifique sua conexão ou credenciais');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setAuthError(null);
    clearOAuthError();

    try {
      const { error } = await signInWithGoogle();
      if (error) {
        setAuthError(error.message || 'Não foi possível conectar ao Google.');
        setGoogleLoading(false);
      }
      // Se não houver erro na Web, o navegador redirecionará para o Google; manter spinner ativo até sair da página
    } catch {
      setAuthError('Não foi possível conectar ao Google.');
      setGoogleLoading(false);
    }
  };

  return (
    <View className="flex-1 bg-background items-center justify-center p-4">
      <View className="w-full max-w-md bg-surface rounded-xl p-6 border border-border shadow-xl">
        <Text className="text-3xl font-bold text-text text-center mb-2">ManutCar</Text>
        <Text className="text-textSecondary text-center mb-6">
          {showResetForm ? 'Recupere o acesso à sua conta' : 'Entre na sua conta'}
        </Text>

        {showResetForm ? (
          <View className="gap-4">
            {resetError && (
              <View className="bg-red-500/10 border border-red-500 rounded-lg p-3">
                <Text className="text-red-400 text-sm text-center">{resetError}</Text>
              </View>
            )}

            {resetSuccess && (
              <View className="bg-emerald-500/10 border border-emerald-500 rounded-lg p-3">
                <Text className="text-emerald-400 text-sm text-center">{resetSuccess}</Text>
              </View>
            )}

            <View>
              <Text className="text-sm text-textSecondary mb-1">E-mail cadastrado</Text>
              <TextInput
                value={resetEmail}
                onChangeText={setResetEmail}
                className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600 focus:border-primary"
                placeholder="seu@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
                placeholderTextColor="#475569"
                style={{ color: '#0F172A' }}
              />
            </View>

            <TouchableOpacity
              onPress={handleRequestPasswordReset}
              disabled={resetLoading}
              className="w-full bg-primary py-3 rounded-lg items-center justify-center mt-2 disabled:opacity-50"
            >
              {resetLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-white font-semibold text-base">Enviar link de recuperação</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setShowResetForm(false)}
              disabled={resetLoading}
              className="py-2 items-center"
            >
              <Text className="text-blue-400 font-semibold text-base">Voltar para o login</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {displayError && (
              <View className="bg-red-500/10 border border-red-500 rounded-lg p-3 mb-4">
                <Text className="text-red-400 text-sm text-center">{displayError}</Text>
              </View>
            )}

            {Platform.OS === 'web' && (
              <View className="mb-5">
                <TouchableOpacity
                  onPress={handleGoogleSignIn}
                  disabled={isBusy}
                  className="w-full bg-white border border-slate-300 py-3 px-4 rounded-lg flex-row items-center justify-center gap-3 disabled:opacity-50"
                >
                  {googleLoading ? (
                    <ActivityIndicator color="#0F172A" />
                  ) : (
                    <>
                      <Image source={{ uri: GOOGLE_ICON_URI }} style={{ width: 20, height: 20 }} />
                      <Text className="text-slate-900 font-semibold text-base">
                        Continuar com Google
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                <View className="flex-row items-center mt-5">
                  <View className="flex-1 h-[1px] bg-border" />
                  <Text className="text-textSecondary text-xs mx-3">ou entre com e-mail</Text>
                  <View className="flex-1 h-[1px] bg-border" />
                </View>
              </View>
            )}

            <View className="gap-4">
              <View>
                <Text className="text-sm text-textSecondary mb-1">E-mail</Text>
                <Controller
                  control={control}
                  name="email"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600 focus:border-primary"
                      placeholder="seu@email.com"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      placeholderTextColor="#475569"
                      style={{ color: '#0F172A' }}
                    />
                  )}
                />
                {errors.email && (
                  <Text className="text-red-500 text-sm mt-1">{errors.email.message}</Text>
                )}
              </View>

              <View>
                <Text className="text-sm text-textSecondary mb-1">Senha</Text>
                <Controller
                  control={control}
                  name="password"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      secureTextEntry
                      className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600 focus:border-primary"
                      placeholder="••••••••"
                      placeholderTextColor="#475569"
                      style={{ color: '#0F172A' }}
                    />
                  )}
                />
                {errors.password && (
                  <Text className="text-red-500 text-sm mt-1">{errors.password.message}</Text>
                )}
                <View className="items-end mt-2">
                  <TouchableOpacity onPress={handleOpenResetForm} disabled={isBusy}>
                    <Text className="text-sm text-blue-400 font-medium">Esqueci minha senha</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                onPress={handleSubmit(onSubmit)}
                disabled={isBusy}
                className="w-full bg-primary py-3 rounded-lg items-center justify-center mt-2 disabled:opacity-50"
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text className="text-white font-semibold text-lg">Entrar</Text>
                )}
              </TouchableOpacity>
            </View>

            <View className="mt-6 flex-row justify-center items-center gap-2">
              <Text className="text-textSecondary">Não tem conta?</Text>
              <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
                <Text className="text-blue-400 font-semibold text-base">Cadastre-se</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </View>
  );
}
