import React, { useEffect, useState } from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  dismissInstallBanner,
  hasDeferredInstallPrompt,
  isInstallBannerDismissed,
  isIosWeb,
  isStandaloneMode,
  subscribePwaInstall,
  triggerPwaInstall,
} from '@/src/utils/pwaInstall';

export function PwaInstallBanner() {
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [canPromptNative, setCanPromptNative] = useState(() => hasDeferredInstallPrompt());
  const [standalone, setStandalone] = useState(() => isStandaloneMode());
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    let mounted = true;

    isInstallBannerDismissed().then((wasDismissed) => {
      if (!mounted) return;
      setDismissed(wasDismissed);
      setLoaded(true);
    });

    const unsubscribe = subscribePwaInstall(() => {
      setCanPromptNative(hasDeferredInstallPrompt());
      setStandalone(isStandaloneMode());
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  if (Platform.OS !== 'web' || !loaded || dismissed || standalone) {
    return null;
  }

  const showIosGuide = !canPromptNative && isIosWeb();
  if (!canPromptNative && !showIosGuide) {
    return null;
  }

  const handleDismiss = async () => {
    setDismissed(true);
    await dismissInstallBanner();
  };

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      const outcome = await triggerPwaInstall();
      if (outcome === 'accepted') {
        await dismissInstallBanner();
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <View className="bg-surface border border-primary/40 rounded-xl mx-4 mt-3 p-3.5">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2 flex-1">
          <Ionicons name="phone-portrait-outline" size={18} color="#60A5FA" />
          <Text className="text-sm font-semibold text-text flex-1">
            Instale o ManutCar no celular
          </Text>
        </View>
        <TouchableOpacity
          onPress={handleDismiss}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Fechar aviso de instalacao"
        >
          <Ionicons name="close" size={18} color="#CBD5E1" />
        </TouchableOpacity>
      </View>

      {canPromptNative ? (
        <View className="mt-1.5">
          <Text className="text-xs text-textSecondary mb-2.5">
            Acesso rápido na tela inicial e uso offline no posto.
          </Text>
          <View className="flex-row items-center gap-3">
            <TouchableOpacity
              onPress={handleInstall}
              disabled={installing}
              className="bg-primary px-3.5 py-2 rounded-lg flex-row items-center gap-1.5"
            >
              <Ionicons name="download-outline" size={15} color="#FFFFFF" />
              <Text className="text-xs font-semibold text-white">
                {installing ? 'Instalando...' : 'Instalar App'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleDismiss} className="px-2 py-2">
              <Text className="text-xs text-textSecondary">Agora não</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View className="mt-1.5">
          <Text className="text-xs text-textSecondary mb-2">
            No Safari, toque em Compartilhar e depois em &quot;Adicionar à Tela de Início&quot;.
          </Text>
          <TouchableOpacity onPress={handleDismiss} className="self-start py-1">
            <Text className="text-xs font-semibold text-blue-400">Entendi</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
