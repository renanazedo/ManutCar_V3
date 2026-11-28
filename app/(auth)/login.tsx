import React from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';

const loginSchema = z.object({
  email: z.string().min(1, 'E-mail é obrigatório').refine(
    (val) => val.trim().includes('@') && val.trim().includes('.'),
    'E-mail inválido'
  ),
  password: z.string().min(6, 'Senha deve ter pelo menos 6 caracteres'),
});

type LoginInput = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [loading, setLoading] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    clearErrors,
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    mode: 'onChange',
  });

  const onSubmit = async (data: LoginInput) => {
    setLoading(true);
    try {
      const trimmedEmail = data.email.trim();
      const { error } = await signIn(trimmedEmail, data.password);

      if (error) {
        Alert.alert('Erro', 'Verifique sua conexão ou credenciais');
        return;
      }

      router.replace('/(app)/(tabs)');
    } catch {
      Alert.alert('Erro', 'Verifique sua conexão ou credenciais');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View className="flex-1 bg-background justify-center p-4">
      <View className="w-full max-w-md bg-surface rounded-xl p-6 border border-border shadow-xl">
        <Text className="text-3xl font-bold text-text text-center mb-2">ManutCar</Text>
        <Text className="text-textSecondary text-center mb-6">Entre na sua conta</Text>

        <View className="space-y-4">
          <View>
            <Text className="text-sm text-textSecondary mb-1 block">E-mail</Text>
            <TextInput
              {...register('email')}
              onChangeText={(text) => {
                clearErrors('email');
                register('email').onChange({ target: { value: text } });
              }}
              className="w-full bg-background border border-border rounded-lg px-4 py-3 text-text placeholder:text-textSecondary focus:border-primary focus:outline-none"
              placeholder="seu@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
            {errors.email && (
              <Text className="text-red-500 text-sm mt-1">{errors.email.message}</Text>
            )}
          </View>

          <View>
            <Text className="text-sm text-textSecondary mb-1 block">Senha</Text>
            <TextInput
              {...register('password')}
              secureTextEntry
              onChangeText={(text) => {
                clearErrors('password');
                register('password').onChange({ target: { value: text } });
              }}
              className="w-full bg-background border border-border rounded-lg px-4 py-3 text-text placeholder:text-textSecondary focus:border-primary focus:outline-none"
              placeholder="••••••••"
              autoComplete="password"
            />
            {errors.password && (
              <Text className="text-red-500 text-sm mt-1">{errors.password.message}</Text>
            )}
          </View>

          <TouchableOpacity
            onPress={handleSubmit(onSubmit)}
            disabled={loading}
            className="w-full bg-primary py-3 rounded-lg items-center justify-center opacity-100 disabled:opacity-50"
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="large" />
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
