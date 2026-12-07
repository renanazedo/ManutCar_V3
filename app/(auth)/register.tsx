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

const registerSchema = z
  .object({
    name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres'),
    email: z
      .string()
      .min(1, 'E-mail é obrigatório')
      .refine((val) => val.trim().includes('@') && val.trim().includes('.'), 'E-mail inválido'),
    password: z.string().min(6, 'Senha deve ter pelo menos 6 caracteres'),
    confirmPassword: z.string().min(6, 'Confirme sua senha'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Senhas não coincidem',
    path: ['confirmPassword'],
  });

type RegisterInput = z.infer<typeof registerSchema>;

export default function RegisterScreen() {
  const router = useRouter();
  const { signUp, signInWithGoogle, oauthError, clearOAuthError } = useAuth();
  const [loading, setLoading] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const isBusy = loading || googleLoading;
  const displayError = authError ?? oauthError;

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (data: RegisterInput) => {
    setLoading(true);
    setAuthError(null);
    setSuccessMessage(null);
    clearOAuthError();

    try {
      const trimmedEmail = data.email.trim();
      const { error } = await signUp(trimmedEmail, data.password, data.name.trim());

      if (error) {
        setAuthError(error.message);
        return;
      }

      setSuccessMessage('Conta criada com sucesso!');
      setTimeout(() => {
        router.replace('/(auth)/login');
      }, 1500);
    } catch {
      setAuthError('Falha ao criar conta. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setAuthError(null);
    setSuccessMessage(null);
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
        <Text className="text-textSecondary text-center mb-6">Crie sua conta</Text>

        {displayError && (
          <View className="bg-red-500/10 border border-red-500 rounded-lg p-3 mb-4">
            <Text className="text-red-400 text-sm text-center">{displayError}</Text>
          </View>
        )}

        {successMessage && (
          <View className="bg-green-500/10 border border-green-500 rounded-lg p-3 mb-4">
            <Text className="text-green-400 text-sm text-center">{successMessage}</Text>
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
              <Text className="text-textSecondary text-xs mx-3">ou cadastre-se com e-mail</Text>
              <View className="flex-1 h-[1px] bg-border" />
            </View>
          </View>
        )}

        <View className="gap-4">
          <View>
            <Text className="text-sm text-textSecondary mb-1">Nome</Text>
            <Controller
              control={control}
              name="name"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600 focus:border-primary"
                  placeholder="Seu nome"
                  autoCapitalize="words"
                  placeholderTextColor="#475569"
                  style={{ color: '#0F172A' }}
                />
              )}
            />
            {errors.name && (
              <Text className="text-red-500 text-sm mt-1">{errors.name.message}</Text>
            )}
          </View>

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
          </View>

          <View>
            <Text className="text-sm text-textSecondary mb-1">Confirmar Senha</Text>
            <Controller
              control={control}
              name="confirmPassword"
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
            {errors.confirmPassword && (
              <Text className="text-red-500 text-sm mt-1">{errors.confirmPassword.message}</Text>
            )}
          </View>

          <TouchableOpacity
            onPress={handleSubmit(onSubmit)}
            disabled={isBusy}
            className="w-full bg-primary py-3 rounded-lg items-center justify-center mt-2 disabled:opacity-50"
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text className="text-white font-semibold text-lg">Cadastrar</Text>
            )}
          </TouchableOpacity>
        </View>

        <View className="mt-6 flex-row justify-center items-center gap-2">
          <Text className="text-textSecondary">Já tem conta?</Text>
          <TouchableOpacity onPress={() => router.replace('/(auth)/login')}>
            <Text className="text-blue-400 font-semibold text-base">Entrar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
