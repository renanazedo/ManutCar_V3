import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export type PwaInstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

const INSTALL_BANNER_DISMISSED_KEY = '@manutcar_pwa_install_dismissed';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let isInitialized = false;
let isInstalled = false;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignora erro de listener isolado para nao interromper demais inscritos
    }
  });
}

export function isStandaloneMode(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return false;
  }

  if (isInstalled) {
    return true;
  }

  const matchesStandaloneMedia =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches === true;

  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isIosStandalone = nav?.standalone === true;

  return matchesStandaloneMedia || isIosStandalone;
}

export function isIosWeb(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') {
    return false;
  }

  const ua = navigator.userAgent || '';
  const isAppleMobile = /iPad|iPhone|iPod/.test(ua);
  const isIpadDesktopMode = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;

  return isAppleMobile || isIpadDesktopMode;
}

export function initPwaInstallCapture(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || isInitialized) {
    return;
  }

  isInitialized = true;

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    isInstalled = true;
    notifyListeners();
  });
}

export function subscribePwaInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function hasDeferredInstallPrompt(): boolean {
  return deferredPrompt !== null;
}

export async function triggerPwaInstall(): Promise<PwaInstallOutcome> {
  if (!deferredPrompt) {
    return 'unavailable';
  }

  const promptEvent = deferredPrompt;
  deferredPrompt = null;

  try {
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      isInstalled = true;
    }
    notifyListeners();
    return outcome;
  } catch {
    notifyListeners();
    return 'unavailable';
  }
}

export async function isInstallBannerDismissed(): Promise<boolean> {
  try {
    const value = await AsyncStorage.getItem(INSTALL_BANNER_DISMISSED_KEY);
    return value === '1';
  } catch {
    return false;
  }
}

export async function dismissInstallBanner(): Promise<void> {
  try {
    await AsyncStorage.setItem(INSTALL_BANNER_DISMISSED_KEY, '1');
  } catch {
    // Silencioso - falha no AsyncStorage nao deve quebrar a UX
  }
}
