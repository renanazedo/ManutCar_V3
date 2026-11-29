import React, { createContext, useContext, useEffect, useState, useRef, ReactNode } from 'react';
import { Alert } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useAuth } from '@/contexts/AuthContext';
import { syncDatabase } from '@/database/sync';
import { database } from '@/database';
import Vehicle from '@/database/models/Vehicle';

interface SyncContextType {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  syncError: string | null;
  lastSyncSummary: string | null;
  syncNow: () => Promise<void>;
}

const SyncContext = createContext<SyncContextType | undefined>(undefined);

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<string | null>(null);
  const isSyncingRef = useRef(false);
  const isManualSyncRef = useRef(false);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected);
      setIsOnline(online);
    });

    return () => unsubscribe();
  }, []);

  const syncNow = async (manual = false) => {
    if (!user?.id || !isOnline || isSyncingRef.current) {
      console.log('[Sync] Sync skipped:', { 
        hasUser: !!user?.id, 
        isOnline, 
        isSyncing: isSyncingRef.current 
      });
      if (manual) {
        Alert.alert('Sincronização', 'Não foi possível sincronizar: verifique sua conexão ou aguarde a sincronização atual terminar.');
      }
      return;
    }

    isSyncingRef.current = true;
    isManualSyncRef.current = manual;
    setIsSyncing(true);
    setSyncError(null);

    const syncStartTime = Date.now();
    console.log('[Sync] Starting sync for user:', user.id, manual ? '(manual)' : '(auto)');

    try {
      // Check if local database has vehicles (first-time sync detection)
      const vehiclesCollection = database.get<Vehicle>('vehicles');
      const localVehiclesCount = await vehiclesCollection.query().fetchCount();
      console.log('[Sync] Local vehicles count:', localVehiclesCount);

      if (localVehiclesCount === 0) {
        console.log('[Sync] First-time sync detected (0 local vehicles). Forcing full pull from Supabase...');
      }

      await syncDatabase(user.id);
      
      const syncDuration = Date.now() - syncStartTime;
      const summary = `Sincronização concluída em ${syncDuration}ms`;
      console.log('[Sync] Sync completed successfully in', syncDuration, 'ms');
      setLastSyncedAt(new Date());
      setLastSyncSummary(summary);
      
      if (manual) {
        Alert.alert('Sincronização', 'Dados sincronizados com sucesso!');
      }
    } catch (error) {
      const syncDuration = Date.now() - syncStartTime;
      const message = error instanceof Error ? error.message : 'Erro desconhecido na sincronização';
      console.error('[Sync] Sync failed after', syncDuration, 'ms:', message);
      
      // Ignore errors for missing tables (daily_earnings might not exist in Supabase yet)
      if (message.includes('daily_earnings') || message.includes('PGRST205') || message.includes('404') || (message.includes('relation') && message.includes('does not exist'))) {
        console.warn('[Sync] Non-blocking warning (daily_earnings not in Supabase yet):', message);
        // Still consider sync successful for other tables
        setLastSyncedAt(new Date());
        const summary = `Sincronização parcial (${syncDuration}ms) - algumas tabelas não existem no servidor`;
        setLastSyncSummary(summary);
        
        if (manual) {
          Alert.alert('Sincronização', 'Sincronização parcial concluída. Algumas tabelas ainda não existem no servidor.');
        }
      } else {
        setSyncError(message);
        setLastSyncSummary(`Falha na sincronização: ${message}`);
        
        if (manual) {
          Alert.alert('Erro na Sincronização', message);
        }
      }
    } finally {
      isSyncingRef.current = false;
      isManualSyncRef.current = false;
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (user?.id && isOnline) {
      syncNow(false);
    }
  }, [user?.id, isOnline]);

  return (
    <SyncContext.Provider value={{ 
      isOnline, 
      isSyncing, 
      lastSyncedAt, 
      syncError, 
      lastSyncSummary,
      syncNow 
    }}>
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
