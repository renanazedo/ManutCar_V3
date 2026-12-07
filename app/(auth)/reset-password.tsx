import React from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';

const resetPasswordSchema = z
  .object({
    password: z.string().min(6, 'Senha deve ter pelo menos 6 caracteres'),
    confirmPassword: z.string().min(6, 'Confirme sua nova senha'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Senhas não coincidem',
    path: ['confirmPassword'],
  });

type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordScreen() {
  const router = useRouter();
  const {
    session,
    loading: authLoading,
    oauthError,
    clearOAuthError,
    updatePassword,
    clearPasswordRecovery,
  } = useAuth();

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const redirectTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (redirectTimeoutRef.current) {
        clearTimeout(redirectTimeoutRef.current);
      }
    };
  }, []);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  });

  const handleBackToLogin = () => {
    clearOAuthError();
    clearPasswordRecovery();
    router.replace('/(auth)/login');
  };

  const onSubmit = async (data: ResetPasswordInput) => {
    if (submitting || successMessage) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const { error } = await updatePassword(data.password);
      if (error) {
        setSubmitError(error.message || 'Não foi possível atualizar a senha. Tente novamente.');
        return;
      }

      setSuccessMessage('Senha atualizada com sucesso! Entrando no aplicativo...');
      redirectTimeoutRef.current = setTimeout(() => {
        router.replace('/(app)/(tabs)');
      }, 1200);
    } catch {
      setSubmitError('Não foi possível atualizar a senha. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View className="flex-1 bg-background items-center justify-center p-4">
      <View className="w-full max-w-md bg-surface rounded-xl p-6 border border-border shadow-xl">
        <Text className="text-3xl font-bold text-text text-center mb-2">ManutCar</Text>
        <Text className="text-textSecondary text-center mb-6">Defina sua nova senha</Text>

        {authLoading ? (
          <View className="py-8 items-center gap-3">
            <ActivityIndicator size="large" color="#3B82F6" />
            <Text className="text-textSecondary text-sm text-center">
              Validando link de recuperação...
            </Text>
          </View>
        ) : !session ? (
          <View className="gap-4">
            <View className="bg-red-500/10 border border-red-500 rounded-lg p-3">
              <Text className="text-red-400 text-sm text-center">
                {oauthError ?? 'Link de recuperação inválido ou expirado. Solicite um novo link na tela de login.'}
              </Text>
            </View>

            <TouchableOpacity
              onPress={handleBackToLogin}
              className="w-full bg-primary py-3 rounded-lg items-center justify-center"
            >
              <Text className="text-white font-semibold text-base">Voltar para o login</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className="gap-4">
            {submitError && (
              <View className="bg-red-500/10 border border-red-500 rounded-lg p-3">
                <Text className="text-red-400 text-sm text-center">{submitError}</Text>
              </View>
            )}

            {successMessage && (
              <View className="bg-emerald-500/10 border border-emerald-500 rounded-lg p-3">
                <Text className="text-emerald-400 text-sm text-center">{successMessage}</Text>
              </View>
            )}

            <View>
              <Text className="text-sm text-textSecondary mb-1">Nova senha</Text>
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
              <Text className="text-sm text-textSecondary mb-1">Confirmar nova senha</Text>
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
              disabled={submitting || Boolean(successMessage)}
              className="w-full bg-primary py-3 rounded-lg items-center justify-center mt-2 disabled:opacity-50"
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-white font-semibold text-lg">Salvar nova senha</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleBackToLogin}
              disabled={submitting}
              className="py-2 items-center"
            >
              <Text className="text-blue-400 font-semibold text-base">Voltar para o login</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}
