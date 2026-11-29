import React from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';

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
  const { signIn } = useAuth();
  const [loading, setLoading] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginInput) => {
    setLoading(true);
    setAuthError(null);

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

  return (
    <View className="flex-1 bg-background items-center justify-center p-4">
      <View className="w-full max-w-md bg-surface rounded-xl p-6 border border-border shadow-xl">
        <Text className="text-3xl font-bold text-text text-center mb-2">ManutCar</Text>
        <Text className="text-textSecondary text-center mb-6">Entre na sua conta</Text>

        {authError && (
          <View className="bg-red-500/10 border border-red-500 rounded-lg p-3 mb-4">
            <Text className="text-red-400 text-sm text-center">{authError}</Text>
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
                  className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500 focus:border-primary"
                  placeholder="seu@email.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholderTextColor="#64748B"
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
                  className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500 focus:border-primary"
                  placeholder="••••••••"
                  placeholderTextColor="#64748B"
                  style={{ color: '#0F172A' }}
                />
              )}
            />
            {errors.password && (
              <Text className="text-red-500 text-sm mt-1">{errors.password.message}</Text>
            )}
          </View>

          <TouchableOpacity
            onPress={handleSubmit(onSubmit)}
            disabled={loading}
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
            <Text className="text-primary font-semibold">Cadastre-se</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
