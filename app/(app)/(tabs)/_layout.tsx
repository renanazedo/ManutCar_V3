import { Tabs } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';
import { useEffect, useRef } from 'react';
import { useSync } from '@/contexts/SyncContext';
import { AppState, Platform } from 'react-native';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const { isOnline, isSyncing, syncNow } = useSync();
  const syncingRef = useRef(false);

  // Auto-sync on reconnect and foreground resume
  useEffect(() => {
    const triggerSync = async () => {
      // Guard against concurrent sync calls
      if (syncingRef.current || !isOnline || isSyncing) return;
      
      syncingRef.current = true;
      try {
        await syncNow();
      } finally {
        syncingRef.current = false;
      }
    };

    // Web: online event
    const handleOnline = () => {
      triggerSync();
    };

    // Web: visibility change (tab becomes visible)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerSync();
      }
    };

    // Mobile: AppState change (app becomes active)
    const handleAppStateChange = (nextState: string) => {
      if (nextState === 'active') {
        triggerSync();
      }
    };

    if (Platform.OS === 'web') {
      window.addEventListener('online', handleOnline);
      document.addEventListener('visibilitychange', handleVisibilityChange);
    } else {
      const subscription = AppState.addEventListener('change', handleAppStateChange);
      return () => {
        subscription.remove();
      };
    }

    return () => {
      if (Platform.OS === 'web') {
        window.removeEventListener('online', handleOnline);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [isOnline, isSyncing, syncNow]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colorScheme === 'dark' ? '#FFFFFF' : '#1E3A8A',
        tabBarInactiveTintColor: colorScheme === 'dark' ? '#CBD5E1' : '#475569',
        tabBarStyle: {
          backgroundColor: colorScheme === 'dark' ? '#1a1a1a' : '#f8f9fa',
          borderTopWidth: 0,
          height: 64,
          paddingTop: 4,
          paddingBottom: 6,
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.1,
          shadowRadius: 4,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
        },
        tabBarItemStyle: {
          paddingVertical: 4,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Início',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="vehicles"
        options={{
          title: 'Veículos',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'car' : 'car-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="fuel"
        options={{
          title: 'Abastecer',
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? 'gas-station' : 'gas-station-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="maintenance"
        options={{
          title: 'Manutenção',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'build' : 'build-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="earnings"
        options={{
          title: 'Ganhos',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'cash' : 'cash-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}
