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
  syncStatus: SyncStatus;
}

interface TableSyncStatus {
  table: string;
  status: 'pending' | 'syncing' | 'success' | 'error' | 'skipped';
  error?: string;
  recordsCount?: number;
  duration?: number;
}

interface SyncStatus {
  overall: 'idle' | 'syncing' | 'completed' | 'partial' | 'failed';
  tables: TableSyncStatus[];
  startedAt: Date | null;
  completedAt: Date | null;
}

const SyncContext = createContext<SyncContextType | undefined>(undefined);

const INITIAL_SYNC_STATUS: SyncStatus = {
  overall: 'idle',
  tables: [],
  startedAt: null,
  completedAt: null,
};

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(INITIAL_SYNC_STATUS);
  const isSyncingRef = useRef(false);
  const pendingSyncRef = useRef(false);
  const isManualSyncRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected);
      setIsOnline(online);
      if (online && !isSyncingRef.current && user?.id) {
        console.log('[Sync] Network restored, triggering auto sync');
        syncNow(false);
      }
    });

    return () => unsubscribe();
  }, [user?.id]);

  const updateTableStatus = (table: string, status: TableSyncStatus['status'], error?: string, recordsCount?: number, duration?: number) => {
    setSyncStatus(prev => ({
      ...prev,
      tables: prev.tables.map(t => 
        t.table === table ? { ...t, status, error, recordsCount, duration } : t
      ),
    }));
  };

  const resetSyncStatus = (tables: string[]) => {
    setSyncStatus({
      overall: 'syncing',
      tables: tables.map(table => ({ table, status: 'pending' })),
      startedAt: new Date(),
      completedAt: null,
    });
  };

  const finalizeSyncStatus = (overall: SyncStatus['overall']) => {
    setSyncStatus(prev => ({
      ...prev,
      overall,
      completedAt: new Date(),
    }));
  };

  const syncNow = async (manual = false) => {
    if (!user?.id || !isOnline) {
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

    if (isSyncingRef.current) {
      pendingSyncRef.current = true;
      console.log('[Sync] Sync queued because another sync is in progress');
      return;
    }

    abortControllerRef.current = new AbortController();
    isSyncingRef.current = true;
    isManualSyncRef.current = manual;
    setIsSyncing(true);
    setSyncError(null);

    const TABLES = ['vehicles', 'fuel_records', 'maintenance_records', 'daily_earnings'];
    resetSyncStatus(TABLES);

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

      await syncDatabase(user.id, {
        onTableStart: (table) => updateTableStatus(table, 'syncing'),
        onTableComplete: (table, recordsCount, duration) => updateTableStatus(table, 'success', undefined, recordsCount, duration),
        onTableError: (table, error) => updateTableStatus(table, 'error', error),
        onTableSkipped: (table, reason) => updateTableStatus(table, 'skipped', reason),
        signal: abortControllerRef.current.signal,
      });
      
      const syncDuration = Date.now() - syncStartTime;
      const summary = `Sincronização concluída em ${syncDuration}ms`;
      console.log('[Sync] Sync completed successfully in', syncDuration, 'ms');
      setLastSyncedAt(new Date());
      setLastSyncSummary(summary);
      finalizeSyncStatus('completed');
      
      if (manual) {
        Alert.alert('Sincronização', 'Dados sincronizados com sucesso!');
      }
    } catch (error) {
      const syncDuration = Date.now() - syncStartTime;
      const message = error instanceof Error ? error.message : 'Erro desconhecido na sincronização';
      console.error('[Sync] Sync failed after', syncDuration, 'ms:', message);
      
      // Check if it's a partial failure (some tables succeeded)
      const hasSuccess = syncStatus.tables.some(t => t.status === 'success');
      const hasError = syncStatus.tables.some(t => t.status === 'error');
      
      if (hasSuccess && hasError) {
        const summary = `Sincronização parcial (${syncDuration}ms) - algumas tabelas falharam`;
        setLastSyncSummary(summary);
        finalizeSyncStatus('partial');
        setSyncError('Algumas tabelas falharam na sincronização');
        
        if (manual) {
          const failedTables = syncStatus.tables.filter(t => t.status === 'error').map(t => t.table).join(', ');
          Alert.alert('Sincronização Parcial', `Algumas tabelas falharam: ${failedTables}. Verifique a conexão e tente novamente.`);
        }
      } else if (message.includes('daily_earnings') || message.includes('PGRST205') || message.includes('404') || (message.includes('relation') && message.includes('does not exist'))) {
        console.warn('[Sync] Non-blocking warning (daily_earnings not in Supabase yet):', message);
        // Still consider sync successful for other tables
        setLastSyncedAt(new Date());
        const summary = `Sincronização parcial (${syncDuration}ms) - algumas tabelas não existem no servidor`;
        setLastSyncSummary(summary);
        finalizeSyncStatus('partial');
        
        if (manual) {
          Alert.alert('Sincronização', 'Sincronização parcial concluída. Algumas tabelas ainda não existem no servidor.');
        }
      } else {
        setSyncError(message);
        setLastSyncSummary(`Falha na sincronização: ${message}`);
        finalizeSyncStatus('failed');
        
        if (manual) {
          Alert.alert('Erro na Sincronização', message);
        }
      }
    } finally {
      isSyncingRef.current = false;
      isManualSyncRef.current = false;
      abortControllerRef.current = null;
      setIsSyncing(false);
      if (pendingSyncRef.current) {
        pendingSyncRef.current = false;
        void syncNow(false);
      }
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
      syncNow,
      syncStatus,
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
