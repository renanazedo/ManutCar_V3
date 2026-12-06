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

let initialOAuthError: string | null = null;
export const hadInitialOAuthCode =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('code');

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const rawErrorCode = searchParams.get('error_code') ?? hashParams.get('error_code');
  const rawErrorDescription =
    searchParams.get('error_description') ?? hashParams.get('error_description');
  const rawError = searchParams.get('error') ?? hashParams.get('error');

  if (rawErrorCode === 'otp_expired') {
    initialOAuthError = 'O link de recuperação expirou ou já foi usado. Solicite um novo link.';
  } else if (rawError === 'access_denied') {
    initialOAuthError = 'Login com Google cancelado.';
  } else if (rawErrorDescription || rawError) {
    const msg = (rawErrorDescription ?? rawError ?? '').replace(/\+/g, ' ');
    try {
      initialOAuthError = decodeURIComponent(msg);
    } catch {
      initialOAuthError = msg;
    }
  }
}

export const consumeInitialOAuthError = (): string | null => {
  const err = initialOAuthError;
  initialOAuthError = null;
  if (err && Platform.OS === 'web' && typeof window !== 'undefined') {
    const url = new URL(window.location.href);
    url.searchParams.delete('error');
    url.searchParams.delete('error_code');
    url.searchParams.delete('error_description');
    if (url.hash.includes('error=')) {
      url.hash = '';
    }
    window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
  }
  return err;
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: createStorageAdapter(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
    flowType: 'pkce',
  },
});

export const getSession = async () => {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) console.error('[Supabase] GetSession Error:', error.message);
  else console.log('[Supabase] Session:', session?.user?.email ?? 'None');
  return session;
};
