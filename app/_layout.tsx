import { useEffect } from 'react';
import { View, Platform } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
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
import { startDocumentReminderScheduler } from '@/src/utils/notifications';
import './global.css';

SplashScreen?.preventAutoHideAsync?.();

function RootLayoutNav() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!session && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (session && (inAuthGroup || segments.length === 0)) {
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
  }, [session, loading, segments]);

  return (
    <View className="flex-1 bg-background">
      <Stack
        screenOptions={{
          headerShown: false,
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(app)" />
        <Stack.Screen name="index" />
        <Stack.Screen name="+not-found" />
      </Stack>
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

  useEffect(() => {
    startDocumentReminderScheduler();
  }, []);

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
