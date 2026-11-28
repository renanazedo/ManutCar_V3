import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra as
  | { supabaseUrl?: string; supabaseAnonKey?: string }
  | undefined;

const supabaseUrl = extra?.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = extra?.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase URL/Anon Key missing. Check app.config.js extra or .env');
}

// Storage adapter que funciona tanto no native quanto no web (SSR-safe)
const createStorageAdapter = () => {
  if (typeof window === 'undefined') {
    // SSR / static export: storage em memória (não persiste, mas não quebra build)
    let memoryStore: Record<string, string> = {};
    return {
      getItem: (key: string) => Promise.resolve(memoryStore[key] ?? null),
      setItem: (key: string, value: string) => { memoryStore[key] = value; return Promise.resolve(); },
      removeItem: (key: string) => { delete memoryStore[key]; return Promise.resolve(); },
    };
  }

  if (Platform.OS === 'web') {
    return {
      getItem: (key: string) => Promise.resolve(localStorage.getItem(key)),
      setItem: (key: string, value: string) => Promise.resolve(localStorage.setItem(key, value)),
      removeItem: (key: string) => Promise.resolve(localStorage.removeItem(key)),
    };
  }

  // Native: usar AsyncStorage (import dinâmico para evitar erro no web)
  return {
    getItem: async (key: string) => {
      const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
      return AsyncStorage.getItem(key);
    },
    setItem: async (key: string, value: string) => {
      const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
      return AsyncStorage.setItem(key, value);
    },
    removeItem: async (key: string) => {
      const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
      return AsyncStorage.removeItem(key);
    },
  };
};

// Realtime config: usa 'ws' apenas no SSR (Node), evita empacotar no web
const createRealtimeConfig = () => {
  if (typeof window === 'undefined') {
    // SSR / static export: requer 'ws' para WebSocket no Node
    return { transport: require('ws') };
  }
  // Browser / Native: usa WebSocket nativo, não passa config customizada
  return undefined;
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: createStorageAdapter(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
  realtime: createRealtimeConfig(),
});

export const getSession = async () => {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) console.error('[Supabase] GetSession Error:', error.message);
  else console.log('[Supabase] Session:', session?.user?.email ?? 'None');
  return session;
};
