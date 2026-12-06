import { useEffect } from 'react';
import { View, Platform } from 'react-native';
import { Stack, useRouter, useSegments, useGlobalSearchParams } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { SyncProvider } from '@/contexts/SyncContext';
import { DatabaseProvider } from '@nozbe/watermelondb/DatabaseProvider';
import { database } from '@/database';
import { supabase } from '@/lib/supabase';
import './global.css';

SplashScreen?.preventAutoHideAsync?.();

function RootLayoutNav() {
  const { session, loading, isPasswordRecovery } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const { ref } = useGlobalSearchParams<{ ref?: string }>();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const onResetPasswordScreen = segments[0] === '(auth)' && segments[1] === 'reset-password';

    if (isPasswordRecovery && !onResetPasswordScreen) {
      router.replace('/(auth)/reset-password');
    } else if (!session && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (
      session &&
      !isPasswordRecovery &&
      !onResetPasswordScreen &&
      (inAuthGroup || segments.length === 0)
    ) {
      router.replace('/(app)/(tabs)');
    }

    // Carregar Eruda para debug mobile apenas na web quando debug=1 na URL
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.search.includes('debug=1')) {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/eruda';
      script.onload = () => {
        // @ts-ignore - eruda é injetado globalmente pelo script
        if (window.eruda) {
          // @ts-ignore
          window.eruda.init();
        }
      };
      document.body.appendChild(script);
    }
  }, [session, loading, segments, isPasswordRecovery]);

  // Captura silenciosa do código de indicação (?ref)
  useEffect(() => {
    const rawRef = ref ?? null;

    if (!rawRef && Platform.OS === 'web' && typeof window !== 'undefined') {
      const webRef = new URLSearchParams(window.location.search).get('ref');
      if (webRef) {
        const code = webRef.trim().toUpperCase();
        AsyncStorage.setItem('@manutcar_pending_ref', code).catch(() => {
          // Silencioso - falha ao salvar não deve quebrar a navegação
        });
      }
      return;
    }

    if (typeof rawRef === 'string' && rawRef.trim().length > 0) {
      const code = rawRef.trim().toUpperCase();
      AsyncStorage.setItem('@manutcar_pending_ref', code).catch(() => {
        // Silencioso - falha ao salvar não deve quebrar a navegação
      });
    }
  }, [ref]);

  // Tenta reivindicar o código de indicação quando o usuário está logado
  useEffect(() => {
    if (loading || !session?.user) return;

    const claimReferral = async () => {
      try {
        const pendingRef = await AsyncStorage.getItem('@manutcar_pending_ref');
        if (!pendingRef) return;

        const { error } = await supabase.rpc('claim_referral', { p_code: pendingRef });
        if (!error) {
          await AsyncStorage.removeItem('@manutcar_pending_ref');
        }
        // Se houver erro (ex: offline), mantém a chave para tentar novamente no próximo acesso
      } catch {
        // Silencioso - falha na reivindicação não deve quebrar a navegação
      }
    };

    claimReferral();
  }, [session, loading]);

  return (
    <View className="flex-1 bg-background">
      <Stack
        screenOptions={{
          headerShown: false,
        }}
      />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen?.hideAsync?.();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <DatabaseProvider database={database}>
      <AuthProvider>
        <SyncProvider>
          <RootLayoutNav />
        </SyncProvider>
      </AuthProvider>
    </DatabaseProvider>
  );
}
