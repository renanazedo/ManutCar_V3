import { View, Text, TextInput, Button } from 'react-native';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { supabase, getSession } from '@/lib/supabase';

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    getSession();

    // TODO: Descomentar na Fase 1 após criar a tabela vehicles
    // supabase.from('vehicles').select('count', { count: 'exact', head: true })
    //   .then(({ count, error }) => {
    //     if (error && error.code !== '42P01') {
    //       console.error('[Supabase] DB Connect Test Error:', error.message);
    //     } else {
    //       console.log('[Supabase] DB Connect Test: OK (HTTP 200/404 expected)');
    //     }
    //   });
  }, []);

  return (
    <View className="flex-1 bg-background items-center justify-center p-4">
      <View className="w-full max-w-md bg-surface rounded-xl p-6 border border-border shadow-xl">
        <Text className="text-3xl font-bold text-text text-center mb-2">ManutCar</Text>
        <Text className="text-textSecondary text-center mb-6">Fase 0: NativeWind v4 + Supabase OK</Text>

        <View className="mb-4">
          <Text className="text-sm text-textSecondary mb-1 block">Input Test (Dark Mode Ready)</Text>
          <TextInput
            className="w-full bg-background border border-border rounded-lg px-4 py-3 text-text placeholder:text-textSecondary focus:border-primary focus:outline-none"
            placeholder="Digite algo..."
          />
        </View>

        <Button
          title="Ir para Dashboard (Mock)"
          onPress={() => router.push('/dashboard')}
          color="#1E3A8A"
        />
      </View>
    </View>
  );
}
