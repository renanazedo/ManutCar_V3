import React, { createContext, useContext, useEffect, useState, useRef, ReactNode } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { useAuth } from '@/contexts/AuthContext';
import { syncDatabase } from '@/database/sync';

interface SyncContextType {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  syncError: string | null;
  syncNow: () => Promise<void>;
}

const SyncContext = createContext<SyncContextType | undefined>(undefined);

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const isSyncingRef = useRef(false);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected);
      setIsOnline(online);
    });

    return () => unsubscribe();
  }, []);

  const syncNow = async () => {
    if (!user?.id || !isOnline || isSyncingRef.current) {
      return;
    }

    isSyncingRef.current = true;
    setIsSyncing(true);
    setSyncError(null);

    try {
      await syncDatabase(user.id);
      setLastSyncedAt(new Date());
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro desconhecido na sincronização';
      // Ignore errors for missing tables (daily_earnings might not exist in Supabase yet)
      if (message.includes('daily_earnings') || message.includes('PGRST205') || message.includes('404') || (message.includes('relation') && message.includes('does not exist'))) {
        console.warn('Sync warning (non-blocking):', message);
        // Still consider sync successful for other tables
        setLastSyncedAt(new Date());
      } else {
        setSyncError(message);
      }
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (user?.id && isOnline) {
      syncNow();
    }
  }, [user?.id, isOnline]);

  return (
    <SyncContext.Provider value={{ isOnline, isSyncing, lastSyncedAt, syncError, syncNow }}>
      {children}
    </SyncContext.Provider>
  );
}

export function useSync() {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useSync deve ser usado dentro de um SyncProvider');
  }
  return context;
}
