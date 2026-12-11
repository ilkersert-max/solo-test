import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { handleNativeBack, initGame } from './game/game-scene';
import { getLocale, setLocale } from './i18n';

// Sync <html lang> with the resolved locale before first paint.
setLocale(getLocale());

const host = document.getElementById('game-container');
if (host) {
  void initGame(host);
}

if (Capacitor.isNativePlatform()) {
  // Android back: close panel / clear selection first, exit only at the root.
  void App.addListener('backButton', () => {
    if (!handleNativeBack()) void App.exitApp();
  });
}

if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(error => {
      console.warn('[pwa] service worker registration failed', error);
    });
  });
}
