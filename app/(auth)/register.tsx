import React from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';

const registerSchema = z.object({
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres'),
  email: z.string().min(1, 'E-mail é obrigatório').refine(
    (val) => val.trim().includes('@') && val.trim().includes('.'),
    'E-mail inválido'
  ),
  password: z.string().min(6, 'Senha deve ter pelo menos 6 caracteres'),
  confirmPassword: z.string().min(6, 'Confirme sua senha'),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Senhas não coincidem',
  path: ['confirmPassword'],
});

type RegisterInput = z.infer<typeof registerSchema>;

export default function RegisterScreen() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [loading, setLoading] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    clearErrors,
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: 'onChange',
  });

  const onSubmit = async (data: RegisterInput) => {
    setLoading(true);
    try {
      const trimmedEmail = data.email.trim();
      const { error } = await signUp(trimmedEmail, data.password, data.name.trim());

      if (error) {
        Alert.alert('Erro', error.message);
        return;
      }

      Alert.alert(
        'Sucesso',
        'Conta criada! Verifique seu e-mail para confirmar.',
        [{ text: 'OK', onPress: () => router.replace('/(auth)/login') }]
      );
    } catch {
      Alert.alert('Erro', 'Falha ao criar conta. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View className="flex-1 bg-background justify-center p-4">
      <View className="w-full max-w-md bg-surface rounded-xl p-6 border border-border shadow-xl">
        <Text className="text-3xl font-bold text-text text-center mb-2">ManutCar</Text>
        <Text className="text-textSecondary text-center mb-6">Crie sua conta</Text>

        <View className="space-y-4">
          <View>
            <Text className="text-sm text-textSecondary mb-1 block">Nome</Text>
            <TextInput
              {...register('name')}
              onChangeText={(text) => {
                clearErrors('name');
                register('name').onChange({ target: { value: text } });
              }}
              className="w-full bg-background border border-border rounded-lg px-4 py-3 text-text placeholder:text-textSecondary focus:border-primary focus:outline-none"
              placeholder="Seu nome"
              autoCapitalize="words"
              autoComplete="name"
            />
            {errors.name && (
              <Text className="text-red-500 text-sm mt-1">{errors.name.message}</Text>
            )}
          </View>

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
              autoComplete="new-password"
            />
            {errors.password && (
              <Text className="text-red-500 text-sm mt-1">{errors.password.message}</Text>
            )}
          </View>

          <View>
            <Text className="text-sm text-textSecondary mb-1 block">Confirmar Senha</Text>
            <TextInput
              {...register('confirmPassword')}
              secureTextEntry
              onChangeText={(text) => {
                clearErrors('confirmPassword');
                register('confirmPassword').onChange({ target: { value: text } });
              }}
              className="w-full bg-background border border-border rounded-lg px-4 py-3 text-text placeholder:text-textSecondary focus:border-primary focus:outline-none"
              placeholder="••••••••"
              autoComplete="new-password"
            />
            {errors.confirmPassword && (
              <Text className="text-red-500 text-sm mt-1">{errors.confirmPassword.message}</Text>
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
              <Text className="text-white font-semibold text-lg">Cadastrar</Text>
            )}
          </TouchableOpacity>
        </View>

        <View className="mt-6 flex-row justify-center items-center gap-2">
          <Text className="text-textSecondary">Já tem conta?</Text>
          <TouchableOpacity onPress={() => router.replace('/(auth)/login')}>
            <Text className="text-primary font-semibold">Entrar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
